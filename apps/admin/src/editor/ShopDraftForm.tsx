import { useForm, useStore } from "@tanstack/react-form";
import { useEffect, useId, useRef, useState } from "react";
import type { SaveOutcome } from "./draft-request";
import type { PhotoUploadOutcome, UploadedPhoto } from "./photo-upload-client";

export type { SaveOutcome } from "./draft-request";

export interface PhotoValue extends UploadedPhoto {
  readonly alt: string;
}

export interface ShopDraftValues {
  readonly name: string;
  readonly type?: string;
  readonly website: string;
  readonly photos: readonly PhotoValue[];
  readonly logoPhotoId?: string;
}

type EditablePhoto = PhotoValue | { id: string; alt: string; file: File };
type EditableValues = Omit<ShopDraftValues, "photos"> & {
  readonly photos: readonly EditablePhoto[];
};

type FieldName = "name" | "website";

const EMPTY: ShopDraftValues = { name: "", website: "", photos: [] };

export function ShopDraftForm({
  save,
  uploadPhoto,
  initialValues = EMPTY,
  formId,
  onBusyChange,
}: {
  readonly save: (values: ShopDraftValues) => Promise<SaveOutcome>;
  readonly uploadPhoto?: (file: File) => Promise<PhotoUploadOutcome>;
  readonly initialValues?: ShopDraftValues;
  readonly formId?: string;
  readonly onBusyChange?: (busy: boolean) => void;
}) {
  const prefix = useId();
  const photoSequence = useRef(0);
  const [errors, setErrors] = useState<
    Partial<
      Record<FieldName | "type" | "photos" | "logoPhotoId" | "form", string>
    >
  >({});
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // Saved values become the new defaults so re-renders do not reset the form.
  const [defaults, setDefaults] = useState<EditableValues>(initialValues);

  const form = useForm({
    defaultValues: defaults,
    onSubmit: async ({ value }) => {
      setSaved(false);
      setUploadError(null);
      onBusyChange?.(true);
      try {
        let photos = [...value.photos];
        let logoPhotoId = value.logoPhotoId;
        for (const photo of value.photos) {
          if (!("file" in photo)) {
            continue;
          }
          if (uploadPhoto === undefined) {
            setUploadError("Photo upload is unavailable.");
            return;
          }
          const result = await uploadPhoto(photo.file);
          if (!result.ok) {
            setUploadError(result.message);
            return;
          }
          const uploaded = { ...result.photo, alt: photo.alt };
          photos = photos.map((item) =>
            item.id === photo.id ? uploaded : item,
          );
          form.setFieldValue("photos", photos);
          if (logoPhotoId === photo.id) {
            logoPhotoId = uploaded.id;
            form.setFieldValue("logoPhotoId", logoPhotoId);
          }
        }
        const uploadedPhotos = photos.map((photo) => {
          if ("file" in photo) {
            throw new Error("A selected photo was not uploaded.");
          }
          return photo;
        });
        const savedValues: ShopDraftValues = {
          ...value,
          photos: uploadedPhotos,
          ...(logoPhotoId === undefined ? {} : { logoPhotoId }),
        };
        const outcome = await save(savedValues);
        if (outcome.ok) {
          setErrors({});
          setSaved(true);
          setDefaults(savedValues);
          form.reset(savedValues);
          return;
        }
        setErrors({
          ...outcome.errors,
          ...(outcome.message === undefined ? {} : { form: outcome.message }),
        });
      } catch (error) {
        console.error("Shop draft save failed", error);
        setErrors({
          form: "The save outcome is uncertain. Check the draft before retrying.",
        });
      } finally {
        onBusyChange?.(false);
      }
    },
  });
  const dirty = useStore(form.store, (state) => state.isDirty);
  const submitting = useStore(form.store, (state) => state.isSubmitting);

  useEffect(() => {
    if (!dirty) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function photos() {
    return (
      <form.Field name="photos">
        {(api) => (
          <fieldset>
            <legend>Photos</legend>
            <p>
              Photos upload when you save. If saving fails, uploaded files may
              remain in storage.
            </p>
            {api.state.value.map((photo, index) => (
              <div key={photo.id}>
                {"file" in photo && <p>{photo.file.name}</p>}
                <label htmlFor={`${prefix}-photo-${photo.id}`}>
                  {`Alternative text for photo ${index + 1}`}
                </label>
                <input
                  id={`${prefix}-photo-${photo.id}`}
                  type="text"
                  value={photo.alt}
                  aria-required={true}
                  onChange={(event) => {
                    setSaved(false);
                    api.handleChange(
                      api.state.value.map((item) =>
                        item.id === photo.id
                          ? { ...item, alt: event.target.value }
                          : item,
                      ),
                    );
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setSaved(false);
                    if (form.getFieldValue("logoPhotoId") === photo.id) {
                      form.setFieldValue("logoPhotoId", "");
                    }
                    api.handleChange(
                      api.state.value.filter((item) => item.id !== photo.id),
                    );
                  }}
                >
                  {`Remove photo ${index + 1}`}
                </button>
              </div>
            ))}
            <form.Field name="logoPhotoId">
              {(logo) => (
                <div>
                  <label htmlFor={`${prefix}-logo`}>Company logo</label>
                  <select
                    id={`${prefix}-logo`}
                    value={logo.state.value ?? ""}
                    aria-invalid={errors.logoPhotoId ? true : undefined}
                    aria-describedby={
                      errors.logoPhotoId ? `${prefix}-logo-error` : undefined
                    }
                    onChange={(event) => {
                      setSaved(false);
                      logo.handleChange(event.target.value);
                    }}
                  >
                    <option value="">Use the first photo</option>
                    {api.state.value.map((photo, index) => (
                      <option key={photo.id} value={photo.id}>
                        {`Photo ${index + 1}${photo.alt ? `: ${photo.alt}` : ""}`}
                      </option>
                    ))}
                  </select>
                  {errors.logoPhotoId && (
                    <p id={`${prefix}-logo-error`} role="alert">
                      {errors.logoPhotoId}
                    </p>
                  )}
                </div>
              )}
            </form.Field>
            <label htmlFor={`${prefix}-add-photo`}>Add photo</label>
            <input
              id={`${prefix}-add-photo`}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={submitting}
              onChange={(event) => {
                const input = event.target;
                const file = input.files?.[0];
                if (file !== undefined) {
                  photoSequence.current += 1;
                  setSaved(false);
                  setUploadError(null);
                  api.handleChange([
                    ...api.state.value,
                    {
                      id: `${prefix}-pending-${photoSequence.current}`,
                      file,
                      alt: "",
                    },
                  ]);
                }
                input.value = "";
              }}
            />
            {uploadError !== null && <p role="alert">{uploadError}</p>}
            {errors.photos !== undefined && <p role="alert">{errors.photos}</p>}
          </fieldset>
        )}
      </form.Field>
    );
  }

  function field(name: FieldName, label: string, type = "text") {
    const errorId = `${prefix}-${name}-error`;
    const error = errors[name];
    return (
      <form.Field name={name}>
        {(api) => (
          <div>
            <label htmlFor={`${prefix}-${name}`}>{label}</label>
            {name === "name" && <span aria-hidden="true"> *</span>}
            <input
              id={`${prefix}-${name}`}
              name={name}
              type={type}
              value={api.state.value}
              aria-required={name === "name" ? true : undefined}
              aria-invalid={error === undefined ? undefined : true}
              aria-describedby={error === undefined ? undefined : errorId}
              onChange={(event) => {
                setSaved(false);
                api.handleChange(event.target.value);
              }}
            />
            {error !== undefined && (
              <p id={errorId} role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      </form.Field>
    );
  }

  return (
    <form
      id={formId}
      className="shop-draft-form"
      aria-label="Shop draft"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <fieldset disabled={submitting}>
        <p>* Required field</p>
        {field("name", "Shop name")}
        <form.Field name="type">
          {(api) => (
            <div>
              <label htmlFor={`${prefix}-type`}>Shop type</label>
              <select
                id={`${prefix}-type`}
                name="type"
                value={api.state.value ?? ""}
                aria-invalid={errors.type === undefined ? undefined : true}
                aria-describedby={
                  errors.type === undefined ? undefined : `${prefix}-type-error`
                }
                onChange={(event) => {
                  setSaved(false);
                  api.handleChange(event.target.value || undefined);
                }}
              >
                <option value="" disabled>
                  Not classified
                </option>
                <option value="roaster">Roaster</option>
                <option value="cafe">Cafe</option>
                <option value="bakery">Bakery</option>
              </select>
              {errors.type !== undefined && (
                <p id={`${prefix}-type-error`} role="alert">
                  {errors.type}
                </p>
              )}
            </div>
          )}
        </form.Field>
        {field("website", "Website", "url")}
        {uploadPhoto !== undefined && photos()}
      </fieldset>
      {errors.form !== undefined && <p role="alert">{errors.form}</p>}
      {formId === undefined && (
        <button type="submit" disabled={submitting}>
          {submitting ? "Saving..." : "Save draft"}
        </button>
      )}
      {saved && <p role="status">Draft saved.</p>}
    </form>
  );
}
