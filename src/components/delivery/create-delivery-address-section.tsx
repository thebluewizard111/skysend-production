"use client";

import { memo, useMemo } from "react";
import {
  CheckCircle2,
  LoaderCircle,
  MapPin,
  MapPinOff,
  MapPinned,
} from "lucide-react";
import { AddressAutocompleteInput } from "@/components/maps/address-autocomplete-input";
import { AppButton } from "@/components/shared/app-button";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  hasSelectableCandidatePoints,
} from "@/lib/candidate-points";
import { cn } from "@/lib/utils";
import type {
  CreateDeliveryAddressDraft,
  CreateDeliveryAddressField,
  CreateDeliveryAddressValidation,
  CreateDeliveryCoverageSummary,
} from "@/lib/create-delivery-addresses";
import type { CandidatePoint, CandidatePointType } from "@/types/candidate-points";
import type { GeoapifyAddressSuggestion } from "@/types/geoapify";
import type { SavedPlace } from "@/types/saved-places";

type CreateDeliveryAddressSectionProps = {
  pickup: CreateDeliveryAddressDraft;
  dropoff: CreateDeliveryAddressDraft;
  pickupValidation: CreateDeliveryAddressValidation;
  dropoffValidation: CreateDeliveryAddressValidation;
  coverageSummary: CreateDeliveryCoverageSummary;
  pickupCandidatePoints: readonly CandidatePoint[];
  dropoffCandidatePoints: readonly CandidatePoint[];
  isPlanningPickupHandoffPoints?: boolean;
  isPlanningDropoffHandoffPoints?: boolean;
  selectedPickupCandidatePointId: string | null;
  selectedDropoffCandidatePointId: string | null;
  activeMapSelectionMode?: CreateDeliveryAddressField | null;
  savedPlaces?: readonly SavedPlace[];
  recentPlaces?: readonly SavedPlace[];
  onAddressChange: (field: CreateDeliveryAddressField, value: string) => void;
  onAddressSelect: (
    field: CreateDeliveryAddressField,
    suggestion: GeoapifyAddressSuggestion,
  ) => void;
  onSavedPlaceSelect?: (
    field: CreateDeliveryAddressField,
    place: SavedPlace,
  ) => void;
  onNotesChange: (field: CreateDeliveryAddressField, value: string) => void;
  onCandidatePointSelect: (
    field: CreateDeliveryAddressField,
    candidatePointId: string,
  ) => void;
  onMapSelect?: (field: CreateDeliveryAddressField) => void;
};

type AddressFieldBlockProps = {
  field: CreateDeliveryAddressField;
  title: string;
  noteLabel: string;
  value: CreateDeliveryAddressDraft;
  validation: CreateDeliveryAddressValidation;
  candidatePoints: readonly CandidatePoint[];
  isPlanningHandoffPoints?: boolean;
  selectedCandidatePointId: string | null;
  isMapModeActive?: boolean;
  savedPlaces?: readonly SavedPlace[];
  recentPlaces?: readonly SavedPlace[];
  onAddressChange: (field: CreateDeliveryAddressField, value: string) => void;
  onAddressSelect: (
    field: CreateDeliveryAddressField,
    suggestion: GeoapifyAddressSuggestion,
  ) => void;
  onSavedPlaceSelect?: (
    field: CreateDeliveryAddressField,
    place: SavedPlace,
  ) => void;
  onNotesChange: (field: CreateDeliveryAddressField, value: string) => void;
  onCandidatePointSelect: (
    field: CreateDeliveryAddressField,
    candidatePointId: string,
  ) => void;
  onMapSelect?: (field: CreateDeliveryAddressField) => void;
};

const coverageStateClassNames = {
  ready: "border-border/80 bg-secondary/45",
  inside: "border-primary/30 bg-primary/10",
  review: "border-warning/35 bg-warning/10",
  outside: "border-destructive/15 bg-destructive/5",
} as const;

const meetingPointTypeLabels: Record<CandidatePointType, string> = {
  curbside: "Street-side meeting point",
  entrance: "Entrance-side meeting point",
  parking: "Parking-side meeting point",
  public_point: "Public access point",
  building_side: "Building-side meeting point",
  street_side: "Street-side meeting point",
  storefront: "Storefront meeting point",
  access: "Pedestrian access point",
};

function formatConfidence(candidatePoint: CandidatePoint) {
  if (!candidatePoint.confidence) {
    return null;
  }

  return `${candidatePoint.confidence} confidence`;
}

function getMeetingPointLabel(candidatePoint: CandidatePoint) {
  if (candidatePoint.recommendationState === "recommended") {
    return "Recommended meeting point";
  }

  return meetingPointTypeLabels[candidatePoint.type];
}

function PlaceShortcutList({
  field,
  title,
  places,
  onSavedPlaceSelect,
}: {
  field: CreateDeliveryAddressField;
  title: string;
  places: readonly SavedPlace[];
  onSavedPlaceSelect?: (
    field: CreateDeliveryAddressField,
    place: SavedPlace,
  ) => void;
}) {
  if (!places.length || !onSavedPlaceSelect) {
    return null;
  }

  return (
    <div className="grid gap-2">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {title}
      </p>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {places.slice(0, 4).map((place) => (
          <button
            key={`${field}-${title}-${place.id}`}
            type="button"
            onClick={() => onSavedPlaceSelect(field, place)}
            className="shrink-0 rounded-full border border-border/80 bg-background/80 px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/35 hover:bg-primary/10"
          >
            Use {place.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function MeetingPointSelector({
  field,
  candidatePoints,
  isPlanningHandoffPoints,
  selectedCandidatePointId,
  onCandidatePointSelect,
}: {
  field: CreateDeliveryAddressField;
  candidatePoints: readonly CandidatePoint[];
  isPlanningHandoffPoints?: boolean;
  selectedCandidatePointId: string | null;
  onCandidatePointSelect: (
    field: CreateDeliveryAddressField,
    candidatePointId: string,
  ) => void;
}) {
  const sortedCandidatePoints = useMemo(() => {
    const recommendationOrder = {
      recommended: 0,
      alternative: 1,
      unavailable: 2,
    } as const;

    return [...candidatePoints].sort((left, right) => {
      if (
        recommendationOrder[left.recommendationState] !==
        recommendationOrder[right.recommendationState]
      ) {
        return (
          recommendationOrder[left.recommendationState] -
          recommendationOrder[right.recommendationState]
        );
      }

      return right.smartScore - left.smartScore;
    });
  }, [candidatePoints]);

  if (candidatePoints.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border/80 bg-background/65 px-4 py-3">
        <p className="text-sm leading-6 text-muted-foreground">
          Nearby meeting points appear after an address or map point is selected.
        </p>
      </div>
    );
  }

  const hasSelectablePoints = hasSelectableCandidatePoints(candidatePoints);
  const recommendedPoint = sortedCandidatePoints.find(
    (candidatePoint) => candidatePoint.recommendationState === "recommended",
  );
  const nearbyPoints = sortedCandidatePoints.filter(
    (candidatePoint) => candidatePoint.id !== recommendedPoint?.id,
  );

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Meet drone here
        </p>
        {isPlanningHandoffPoints ? (
          <LoaderCircle className="size-4 animate-spin text-muted-foreground" />
        ) : null}
      </div>

      <div className="grid gap-2">
        {recommendedPoint ? (
          <MeetingPointButton
            field={field}
            candidatePoint={recommendedPoint}
            isSelected={selectedCandidatePointId === recommendedPoint.id}
            onCandidatePointSelect={onCandidatePointSelect}
          />
        ) : null}

        {nearbyPoints.length > 0 ? (
          <details className="group rounded-[calc(var(--radius)+0.3rem)] border border-border/70 bg-background/45 px-3.5 py-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-foreground">
              <span>Nearby meeting points</span>
              <span className="text-xs text-muted-foreground">
                {nearbyPoints.length} available
              </span>
            </summary>
            <div className="mt-3 grid gap-2">
              {nearbyPoints.slice(0, 3).map((candidatePoint) => (
                <MeetingPointButton
                  key={candidatePoint.id}
                  field={field}
                  candidatePoint={candidatePoint}
                  isSelected={selectedCandidatePointId === candidatePoint.id}
                  onCandidatePointSelect={onCandidatePointSelect}
                />
              ))}
            </div>
          </details>
        ) : null}
      </div>

      {!hasSelectablePoints ? (
        <div className="rounded-2xl border border-border/80 bg-background/80 px-4 py-3">
          <p className="font-medium text-foreground">Select another point</p>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            This address is outside the active Pitești zone. Choose a covered point
            before continuing.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function MeetingPointButton({
  field,
  candidatePoint,
  isSelected,
  onCandidatePointSelect,
}: {
  field: CreateDeliveryAddressField;
  candidatePoint: CandidatePoint;
  isSelected: boolean;
  onCandidatePointSelect: (
    field: CreateDeliveryAddressField,
    candidatePointId: string,
  ) => void;
}) {
  const isUnavailable = candidatePoint.recommendationState === "unavailable";
  const confidence = formatConfidence(candidatePoint);

  return (
    <button
      key={candidatePoint.id}
      type="button"
      disabled={isUnavailable}
      onClick={() => onCandidatePointSelect(field, candidatePoint.id)}
      className={cn(
        "rounded-[calc(var(--radius)+0.35rem)] border px-3.5 py-3 text-left transition-colors",
        isSelected
          ? "border-primary/55 bg-primary/10 ring-4 ring-ring"
          : isUnavailable
            ? "border-border/80 bg-background/60 opacity-70"
            : "border-border/80 bg-background/75 hover:border-primary/35 hover:bg-secondary/55",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="grid gap-2">
            <p className="font-medium leading-6 text-foreground">
              {getMeetingPointLabel(candidatePoint)}
            </p>
            {isSelected ? (
              <StatusBadge
                label="Meet drone here"
                tone="info"
                className="w-fit px-2 py-1 text-[0.68rem]"
              />
            ) : null}
          </div>
          <p className="mt-1 text-sm leading-5 text-muted-foreground">
            {candidatePoint.reason ?? candidatePoint.description}
          </p>
        </div>
        {candidatePoint.recommendationState === "recommended" ? (
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap gap-2 text-xs leading-5 text-muted-foreground">
        <span>{candidatePoint.distanceFromOriginMeters} m away</span>
        {confidence ? <span>{confidence}</span> : null}
      </div>
    </button>
  );
}

const AddressFieldBlock = memo(function AddressFieldBlock({
  field,
  title,
  noteLabel,
  value,
  validation,
  candidatePoints,
  isPlanningHandoffPoints,
  selectedCandidatePointId,
  isMapModeActive,
  savedPlaces = [],
  recentPlaces = [],
  onAddressChange,
  onAddressSelect,
  onSavedPlaceSelect,
  onNotesChange,
  onCandidatePointSelect,
  onMapSelect,
}: AddressFieldBlockProps) {
  return (
    <section
      className={cn(
        "grid gap-3 rounded-[calc(var(--radius)+0.5rem)] border p-3",
        isMapModeActive
          ? "border-primary/45 bg-primary/10"
          : coverageStateClassNames[
              validation.state === "empty" ? "ready" : validation.state
            ],
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-foreground">{title}</p>
          <p className="mt-1 line-clamp-1 text-xs leading-5 text-muted-foreground">
            {validation.helperText}
          </p>
        </div>
        <StatusBadge
          label={validation.badgeLabel}
          tone={validation.tone}
          className="px-2 py-1 text-[0.68rem]"
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <AddressAutocompleteInput
          label={field === "pickup" ? "Pickup address" : "Drop-off address"}
          value={value.address}
          placeholder="Street, number, area"
          ariaInvalid={validation.state === "outside"}
          hasResolvedSelection={
            value.selectedAddress?.formattedAddress === value.address.trim()
          }
          onChange={(nextValue) => onAddressChange(field, nextValue)}
          onSelect={(suggestion) => onAddressSelect(field, suggestion)}
        />
        <AppButton
          type="button"
          variant={isMapModeActive ? "default" : "outline"}
          size="icon"
          aria-label={
            field === "pickup"
              ? "Select pickup point on map"
              : "Select drop-off point on map"
          }
          onClick={() => onMapSelect?.(field)}
        >
          <MapPinned className="size-4" />
        </AppButton>
      </div>

      <div className="grid gap-3">
        <PlaceShortcutList
          field={field}
          title="Saved places"
          places={savedPlaces}
          onSavedPlaceSelect={onSavedPlaceSelect}
        />
        <PlaceShortcutList
          field={field}
          title="Recent places"
          places={recentPlaces}
          onSavedPlaceSelect={onSavedPlaceSelect}
        />
      </div>

      <details className="group rounded-[calc(var(--radius)+0.3rem)] border border-border/70 bg-background/45 px-3.5 py-3">
        <summary className="cursor-pointer list-none text-sm font-medium text-foreground">
          {noteLabel}
        </summary>
        <textarea
          value={value.notes}
          rows={3}
          aria-label={`${title} notes`}
          placeholder="Entrance, reception, building side or short access note"
          onChange={(event) => onNotesChange(field, event.target.value)}
          className="mt-3 min-h-20 w-full rounded-[var(--ui-radius-card)] border border-input bg-card px-4 py-3 text-sm leading-6 outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/90 focus-visible:border-primary/15 focus-visible:ring-4 focus-visible:ring-ring"
        />
      </details>

      <MeetingPointSelector
        field={field}
        candidatePoints={candidatePoints}
        isPlanningHandoffPoints={isPlanningHandoffPoints}
        selectedCandidatePointId={selectedCandidatePointId}
        onCandidatePointSelect={onCandidatePointSelect}
      />
    </section>
  );
});

export const CreateDeliveryAddressSection = memo(function CreateDeliveryAddressSection({
  pickup,
  dropoff,
  pickupValidation,
  dropoffValidation,
  coverageSummary,
  pickupCandidatePoints,
  dropoffCandidatePoints,
  isPlanningPickupHandoffPoints,
  isPlanningDropoffHandoffPoints,
  selectedPickupCandidatePointId,
  selectedDropoffCandidatePointId,
  activeMapSelectionMode,
  savedPlaces = [],
  recentPlaces = [],
  onAddressChange,
  onAddressSelect,
  onSavedPlaceSelect,
  onNotesChange,
  onCandidatePointSelect,
  onMapSelect,
}: CreateDeliveryAddressSectionProps) {
  return (
    <div className="grid gap-3">
      <div className="grid gap-3">
        <AddressFieldBlock
          field="pickup"
          title="Pickup"
          noteLabel="Add pickup notes"
          value={pickup}
          validation={pickupValidation}
          candidatePoints={pickupCandidatePoints}
          isPlanningHandoffPoints={isPlanningPickupHandoffPoints}
          selectedCandidatePointId={selectedPickupCandidatePointId}
          isMapModeActive={activeMapSelectionMode === "pickup"}
          savedPlaces={savedPlaces}
          recentPlaces={recentPlaces}
          onAddressChange={onAddressChange}
          onAddressSelect={onAddressSelect}
          onSavedPlaceSelect={onSavedPlaceSelect}
          onNotesChange={onNotesChange}
          onCandidatePointSelect={onCandidatePointSelect}
          onMapSelect={onMapSelect}
        />

        <AddressFieldBlock
          field="dropoff"
          title="Drop-off"
          noteLabel="Add drop-off notes"
          value={dropoff}
          validation={dropoffValidation}
          candidatePoints={dropoffCandidatePoints}
          isPlanningHandoffPoints={isPlanningDropoffHandoffPoints}
          selectedCandidatePointId={selectedDropoffCandidatePointId}
          isMapModeActive={activeMapSelectionMode === "dropoff"}
          savedPlaces={savedPlaces}
          recentPlaces={recentPlaces}
          onAddressChange={onAddressChange}
          onAddressSelect={onAddressSelect}
          onSavedPlaceSelect={onSavedPlaceSelect}
          onNotesChange={onNotesChange}
          onCandidatePointSelect={onCandidatePointSelect}
          onMapSelect={onMapSelect}
        />
      </div>

      <div
        className={cn(
          "rounded-[calc(var(--radius)+0.35rem)] border px-3.5 py-3",
          coverageStateClassNames[coverageSummary.state],
        )}
      >
        <div className="flex items-center gap-3">
          {coverageSummary.state === "outside" ? (
            <MapPinOff className="size-4 shrink-0 text-foreground" />
          ) : (
            <MapPin className="size-4 shrink-0 text-foreground" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">{coverageSummary.title}</p>
            <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">
              {coverageSummary.description}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
});

AddressFieldBlock.displayName = "AddressFieldBlock";
CreateDeliveryAddressSection.displayName = "CreateDeliveryAddressSection";
