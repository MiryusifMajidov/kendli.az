"use client";

import { useState } from "react";
import { listingChanged } from "@/components/post/actions";
import { prepareForUpload } from "@/components/post/image";
import { errorText, fmt, MAX_PHOTOS, type PhotoItem } from "@/components/post/model";
import { StepPhotos } from "@/components/post/StepPhotos";
import { removeListingPhoto, uploadListingPhoto, type ListingPhoto } from "@/lib/actions/post";
import { networkFail } from "@/lib/network-fail";
import type { PostStrings } from "@/i18n/post";
import { ConfirmDialog } from "./ConfirmDialog";

/** Photos of an existing listing. Each change is saved at once, apart from the text form above it. */
export function EditPhotos({ listingId, initial, s, cancel }: { listingId: string; initial: ListingPhoto[]; s: PostStrings; cancel: string }) {
  const [photos, setPhotos] = useState(initial);
  /** Chosen files that are still being prepared or uploaded. */
  const [waiting, setWaiting] = useState<PhotoItem[]>([]);
  const [notices, setNotices] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function add(files: File[]) {
    const accepted = files.slice(0, MAX_PHOTOS - photos.length);
    const problems = files.length > accepted.length ? [s.photoLimit] : [];
    const items = accepted.map((f): PhotoItem => ({ key: crypto.randomUUID(), name: f.name, file: null, url: null }));
    setBusy(true);
    setSaved(false);
    setNotices([]);
    setWaiting(items);
    let added = 0;
    // One at a time, like the post form: less memory on cheap phones, and the chosen order is kept.
    for (const [i, original] of accepted.entries()) {
      const file = await prepareForUpload(original, i).catch(() => null);
      if (!file) problems.push(fmt(s.photoUnreadable, { name: original.name }));
      else {
        const form = new FormData();
        form.append("photo", file);
        const r = await uploadListingPhoto(listingId, form).catch(networkFail);
        if (!r.ok) {
          // The next photos would most likely fail for the same reason.
          problems.push(errorText(r.code, s));
          break;
        }
        setPhotos(r.photos);
        added++;
      }
      setWaiting((list) => list.filter((p) => p.key !== items[i].key));
    }
    if (added) await listingChanged(listingId).catch(() => undefined);
    setWaiting([]);
    setNotices(problems);
    setSaved(added > 0);
    setBusy(false);
  }

  async function remove(photoId: string) {
    setBusy(true);
    setSaved(false);
    setNotices([]);
    setRemoveError(null);
    const r = await removeListingPhoto(listingId, photoId).catch(networkFail);
    // Already deleted, for example in another tab.
    const gone = !r.ok && r.code === "photo_not_found";
    if (r.ok || gone) {
      setPhotos((list) => (r.ok ? r.photos : list.filter((p) => p.id !== photoId)));
      await listingChanged(listingId).catch(() => undefined);
      setRemoving(null);
      setSaved(true);
    } else setRemoveError(errorText(r.code, s));
    setBusy(false);
  }

  return (
    <>
      <fieldset disabled={busy} aria-busy={busy || undefined} className="min-w-0">
        <StepPhotos
          photos={[...photos.map((p): PhotoItem => ({ key: p.id, name: "", file: null, url: p.url })), ...waiting]}
          s={s}
          errors={{}}
          notices={notices}
          onAdd={(files) => void add(files)}
          onRemove={setRemoving}
        />
      </fieldset>
      <p role="status" className="mt-3 text-base font-semibold text-field-dark empty:hidden">{saved ? s.photosSaved : ""}</p>
      <ConfirmDialog
        open={removing !== null}
        title={s.removePhotoConfirm}
        confirmLabel={s.removePhoto}
        cancelLabel={cancel}
        danger
        pending={busy}
        error={removeError}
        onConfirm={() => removing && void remove(removing)}
        onClose={() => {
          setRemoving(null);
          setRemoveError(null);
        }}
      />
    </>
  );
}
