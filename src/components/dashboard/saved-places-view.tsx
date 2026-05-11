"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPinned, Pencil, Plus, Trash2 } from "lucide-react";
import { AppButton } from "@/components/shared/app-button";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  deleteSavedPlace,
  readSavedPlaces,
  savePlace,
  subscribeSavedPlaces,
} from "@/lib/saved-places";
import type { SavedPlace, SavedPlaceCategory } from "@/types/saved-places";

type SavedPlaceFormState = {
  id: string | null;
  label: string;
  address: string;
  latitude: string;
  longitude: string;
  notes: string;
  category: SavedPlaceCategory;
};

const emptyForm: SavedPlaceFormState = {
  id: null,
  label: "",
  address: "",
  latitude: "",
  longitude: "",
  notes: "",
  category: "custom",
};

const categoryLabels: Record<SavedPlaceCategory, string> = {
  home: "Home",
  school: "School",
  work: "Work",
  custom: "Custom",
  recent: "Recent",
};

function formFromPlace(place: SavedPlace): SavedPlaceFormState {
  return {
    id: place.id,
    label: place.label,
    address: place.address,
    latitude: String(place.coordinates.latitude),
    longitude: String(place.coordinates.longitude),
    notes: place.notes,
    category: place.category === "recent" ? "custom" : place.category,
  };
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ro-RO", {
    dateStyle: "medium",
  }).format(new Date(value));
}

export function SavedPlacesView() {
  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [form, setForm] = useState<SavedPlaceFormState>(emptyForm);
  const [formMessage, setFormMessage] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setPlaces(readSavedPlaces());

    refresh();

    return subscribeSavedPlaces(refresh);
  }, []);

  const canSave = useMemo(() => {
    const latitude = Number(form.latitude);
    const longitude = Number(form.longitude);

    return (
      form.label.trim().length > 0 &&
      form.address.trim().length > 0 &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude)
    );
  }, [form]);

  const handleSave = () => {
    const latitude = Number(form.latitude);
    const longitude = Number(form.longitude);

    if (!canSave) {
      setFormMessage("Add a name, address and valid coordinates before saving.");
      return;
    }

    savePlace(
      {
        label: form.label,
        address: form.address,
        notes: form.notes,
        category: form.category,
        coordinates: { latitude, longitude },
      },
      form.id ?? undefined,
    );
    setForm(emptyForm);
    setFormMessage("Saved place updated.");
  };

  const handleDelete = (placeId: string) => {
    deleteSavedPlace(placeId);
    setForm((currentValue) =>
      currentValue.id === placeId ? emptyForm : currentValue,
    );
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start">
      <SectionCard
        eyebrow="Places"
        title={places.length ? "Saved places" : "No saved places yet"}
        description={
          places.length
            ? "Use saved places to fill pickup or drop-off faster in Create Delivery."
            : "Add trusted pickup and drop-off points you use often."
        }
      >
        {places.length ? (
          <div className="grid gap-3">
            {places.map((place) => (
              <article
                key={place.id}
                className="grid gap-4 rounded-[calc(var(--radius)+0.5rem)] border border-border/80 bg-secondary/35 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <MapPinned className="size-4 text-primary" />
                    <p className="font-medium text-foreground">{place.label}</p>
                    <StatusBadge
                      label={categoryLabels[place.category]}
                      tone="neutral"
                    />
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {place.address}
                  </p>
                  {place.notes ? (
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      {place.notes}
                    </p>
                  ) : null}
                  <p className="mt-3 text-xs text-muted-foreground">
                    Updated {formatDate(place.updatedAt)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 md:justify-end">
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setForm(formFromPlace(place))}
                  >
                    <Pencil className="size-4" />
                    Edit
                  </AppButton>
                  <AppButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(place.id)}
                  >
                    <Trash2 className="size-4" />
                    Delete
                  </AppButton>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-[calc(var(--radius)+0.375rem)] border border-dashed border-border/80 bg-secondary/30 p-5">
            <div className="flex items-start gap-3">
              <MapPinned className="mt-0.5 size-4 text-foreground" />
              <p className="text-sm leading-6 text-muted-foreground">
                Save places like Home, School, Work or a frequent store. They
                will appear as shortcuts in the Route step.
              </p>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard
        eyebrow={form.id ? "Edit place" : "Add place"}
        title={form.id ? "Update saved place" : "Add saved place"}
        description="Use exact coordinates from a known point inside the active Pitești service area."
      >
        <div className="grid gap-3">
          <label className="grid gap-2">
            <span className="text-sm font-medium text-foreground">Name</span>
            <input
              value={form.label}
              onChange={(event) =>
                setForm((currentValue) => ({
                  ...currentValue,
                  label: event.target.value,
                }))
              }
              placeholder="Home, Work, VIVO Mall"
              className="h-11 rounded-2xl border border-input bg-card px-4 text-sm outline-none focus-visible:ring-4 focus-visible:ring-ring"
            />
          </label>
          <label className="grid gap-2">
            <span className="text-sm font-medium text-foreground">Address</span>
            <input
              value={form.address}
              onChange={(event) =>
                setForm((currentValue) => ({
                  ...currentValue,
                  address: event.target.value,
                }))
              }
              placeholder="Street, number, city"
              className="h-11 rounded-2xl border border-input bg-card px-4 text-sm outline-none focus-visible:ring-4 focus-visible:ring-ring"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-2">
              <span className="text-sm font-medium text-foreground">Latitude</span>
              <input
                value={form.latitude}
                onChange={(event) =>
                  setForm((currentValue) => ({
                    ...currentValue,
                    latitude: event.target.value,
                  }))
                }
                inputMode="decimal"
                className="h-11 rounded-2xl border border-input bg-card px-4 text-sm outline-none focus-visible:ring-4 focus-visible:ring-ring"
              />
            </label>
            <label className="grid gap-2">
              <span className="text-sm font-medium text-foreground">Longitude</span>
              <input
                value={form.longitude}
                onChange={(event) =>
                  setForm((currentValue) => ({
                    ...currentValue,
                    longitude: event.target.value,
                  }))
                }
                inputMode="decimal"
                className="h-11 rounded-2xl border border-input bg-card px-4 text-sm outline-none focus-visible:ring-4 focus-visible:ring-ring"
              />
            </label>
          </div>
          <label className="grid gap-2">
            <span className="text-sm font-medium text-foreground">Category</span>
            <select
              value={form.category}
              onChange={(event) =>
                setForm((currentValue) => ({
                  ...currentValue,
                  category: event.target.value as SavedPlaceCategory,
                }))
              }
              className="h-11 rounded-2xl border border-input bg-card px-4 text-sm outline-none focus-visible:ring-4 focus-visible:ring-ring"
            >
              <option value="home">Home</option>
              <option value="school">School</option>
              <option value="work">Work</option>
              <option value="custom">Custom</option>
            </select>
          </label>
          <label className="grid gap-2">
            <span className="text-sm font-medium text-foreground">
              Location notes
            </span>
            <textarea
              value={form.notes}
              onChange={(event) =>
                setForm((currentValue) => ({
                  ...currentValue,
                  notes: event.target.value,
                }))
              }
              rows={3}
              className="rounded-2xl border border-input bg-card px-4 py-3 text-sm outline-none focus-visible:ring-4 focus-visible:ring-ring"
            />
          </label>
          {formMessage ? (
            <p className="text-sm leading-6 text-muted-foreground">{formMessage}</p>
          ) : null}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            <AppButton
              type="button"
              variant="outline"
              onClick={() => {
                setForm(emptyForm);
                setFormMessage(null);
              }}
            >
              Reset
            </AppButton>
            <AppButton type="button" disabled={!canSave} onClick={handleSave}>
              <Plus className="size-4" />
              {form.id ? "Update place" : "Save place"}
            </AppButton>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
