"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Loader2, TriangleAlert } from "lucide-react";
import { useLocations } from "@/hooks/useLocations";
import { WizardField, controlClass } from "@/features/wizard-kit/WizardField";
import { LocationPinPicker } from "@/components/LocationPinPicker";
import type { LocationFields } from "@/hooks/useLocationPinHandlers";
import type { PinTone } from "@/components/LocationPinPicker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type LatLng = { lat: number; lng: number };

/**
 * Step 4 — "Where is the item?".
 *
 * <p>The map pin is the source of truth for coordinates (matching measures the
 * 10 km radius from it). Searching for a place, "Use my current location", or
 * tapping/dragging the map moves the pin and fills the address fields. Typing
 * the address by hand moves the pin to it. The fields stay editable for
 * corrections.
 *
 * <p>With no pin yet the map opens on the donor's profile location, but no pin
 * is dropped there: the profile location is no longer shown or edited
 * anywhere, so a silent pin could be stale.
 *
 * <p>If the map cannot load, the fields are the input: the typed address is
 * geocoded for approximate coordinates (profile location as the last resort).
 */
/**
 * Lets the wizard wait for this step before validating or saving: `flush()`
 * runs a typed address that is still waiting for its debounce, then waits for
 * any pin → address lookup in flight. False only when the latest typed address
 * could not be placed (the pin no longer matches the fields).
 */
export type LocationStepHandle = { flush: () => Promise<boolean> };

const TYPED_NOT_PLACED = "We couldn't place this address. Drop the pin on the map to continue.";

export function LocationStep({
  model, errors, lookup, profileCenter, onChange, onPin, onGeocodeTyped, controlRef, onBusyChange, tone = "donor",
}: {
  model: LocationFields;
  errors: Record<string, string>;
  lookup: { running: boolean; error: string | null; whenIdle?: () => Promise<void> };
  profileCenter: LatLng | null;
  onChange: <K extends keyof LocationFields>(key: K, value: LocationFields[K]) => void;
  onPin: (lat: number, lng: number, opts?: { onlyEmpty?: boolean }) => void;
  /** Resolves true when the typed address was placed. */
  onGeocodeTyped: (q: { postalcode: string; city: string; state: string; countryCode: string }, useProfileFallback: boolean) => Promise<boolean> | void;
  controlRef?: React.Ref<LocationStepHandle>;
  /**
   * True from the moment a new location is being worked out (current
   * location, a chosen search result, a pin's address lookup, a typed
   * address) until its fields are filled. The wizard holds Continue meanwhile.
   */
  onBusyChange?: (busy: boolean) => void;
  /** Pin and button colour; the listing wizard keeps the default donor orange. */
  tone?: PinTone;
}) {
  const { countries, states, cities } = useLocations(model.countryIso, model.stateIso);
  const [mapDown, setMapDown] = useState(false);
  const onUnavailable = useCallback(() => setMapDown(true), []);

  const pin = model.latitude != null && model.longitude != null ? { lat: model.latitude, lng: model.longitude } : null;

  const pick = useCallback((lat: number, lng: number) => onPin(lat, lng), [onPin]);

  // On arrival with a pin (a resumed draft) but an incomplete address: fill the
  // blanks from the pin. Never overwrites anything.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current || mapDown || !pin) return;
    arrived.current = true;
    if (!model.pincode.trim() || !model.city.trim()) onPin(pin.lat, pin.lng, { onlyEmpty: true });
  }, [pin, mapDown, model.pincode, model.city, onPin]);

  // Typed address → pin. Counts only the donor's own edits: the fields a pin
  // lookup fills arrive through onPin, never through here, so a pin can't
  // re-trigger itself.
  const [typed, setTyped] = useState(0);
  /** A typed address is waiting for its debounce or its lookup. */
  const [typedBusy, setTypedBusy] = useState(false);
  const edit = useCallback(<K extends keyof LocationFields>(key: K, value: LocationFields[K]) => {
    onChange(key, value);
    setTyped(n => n + 1);
    setTypedBusy(true);
  }, [onChange]);
  const stateName = states.find(s => s.value === model.stateIso)?.label ?? "";
  // Read at run time, so a flush uses what was typed last, not what was there
  // when the debounce started.
  const latest = useRef({ model, stateName, mapDown });
  latest.current = { model, stateName, mapDown };
  const typedPending = useRef(false);
  const typedInFlight = useRef<Promise<boolean> | null>(null);
  const [typedFailed, setTypedFailed] = useState(false);
  const runTyped = useCallback(() => {
    typedPending.current = false;
    const { model: m, stateName: st, mapDown: down } = latest.current;
    // Nothing to place yet (e.g. the state changed and cleared the city): not a failure.
    if (!m.city.trim() && !m.pincode.trim()) { setTypedFailed(false); setTypedBusy(false); return Promise.resolve(true); }
    const run = Promise.resolve(onGeocodeTyped({
      postalcode: m.pincode.trim(), city: m.city.trim(), state: st, countryCode: m.countryIso,
    }, down)).then(placed => placed !== false);
    typedInFlight.current = run;
    void run.then(ok => {
      if (typedInFlight.current !== run) return;
      typedInFlight.current = null;
      setTypedFailed(!ok);
      setTypedBusy(false);
    });
    return run;
  }, [onGeocodeTyped]);
  useEffect(() => {
    if (typed === 0) return;
    typedPending.current = true;
    const t = setTimeout(() => { if (typedPending.current) void runTyped(); }, 1200);
    return () => clearTimeout(t);
  }, [typed, runTyped]);

  useImperativeHandle(controlRef, () => ({
    flush: async () => {
      let ok = true;
      if (typedPending.current) ok = await runTyped();
      else if (typedInFlight.current) ok = await typedInFlight.current;
      await lookup.whenIdle?.();
      return ok;
    },
  }), [runTyped, lookup.whenIdle]);

  // A pin placed on the map, by search or by location wins over a typed
  // address: it cancels one still waiting (or in flight, whose result is then
  // ignored) and clears a failed one.
  const pickClearing = useCallback((lat: number, lng: number) => {
    typedPending.current = false;
    typedInFlight.current = null;
    setTypedFailed(false);
    setTypedBusy(false);
    pick(lat, lng);
  }, [pick]);

  const [pickerBusy, setPickerBusy] = useState(false);
  const busy = pickerBusy || lookup.running || typedBusy;
  const onBusyChangeRef = useRef(onBusyChange);
  onBusyChangeRef.current = onBusyChange;
  useEffect(() => { onBusyChangeRef.current?.(busy); }, [busy]);
  // Leaving the step must not leave the wizard holding Continue.
  useEffect(() => () => { onBusyChangeRef.current?.(false); }, []);

  // The lookup box above already says it could not place the address; repeat it only when it is gone.
  const pinError = errors.latitude || errors.longitude || (typedFailed && !mapDown && !lookup.error ? TYPED_NOT_PLACED : "");

  return (
    <div className="space-y-2">
      <LocationPinPicker
        tone={tone} pin={pin} fallbackCenter={profileCenter}
        onPick={pickClearing} onUnavailable={onUnavailable} onBusyChange={setPickerBusy}
        showSearch showLocateButton
        hint={lookup.running ? null : undefined}
      />

      <div data-field="latitude" tabIndex={-1} className="space-y-1.5 outline-none">
        {lookup.running && (
          <p role="status" className="flex items-center gap-1.5 text-2xs font-semibold text-stone-600 dark:text-stone-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Looking up the address…
          </p>
        )}
        {lookup.error && !lookup.running && (
          <p role="alert" className="flex items-start gap-1.5 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-2xs font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            {lookup.error}
          </p>
        )}
        {pinError && (
          <p role="alert" className="text-2xs font-semibold text-red-600 dark:text-red-400">
            {mapDown ? "We couldn't place this address — check the city and PIN code." : pinError}
          </p>
        )}
      </div>

      <WizardField label="Country" required error={errors.countryIso}>
        {({ id, describedBy, invalid }) => (
          // The site's styled dropdown (1 Dec 2026), not the browser's blue list.
          <Select value={(model.countryIso) || undefined} onValueChange={v => edit("countryIso", v)}>
            <SelectTrigger id={id} name="countryIso" aria-describedby={describedBy} aria-invalid={invalid} className="h-11 w-full rounded-xl text-sm">
              <SelectValue placeholder={"Select a country"} />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72 rounded-xl">
              {countries.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </WizardField>

      <WizardField label="State / province" required error={errors.stateIso}>
        {({ id, describedBy, invalid }) => (
          // The site's styled dropdown (1 Dec 2026), not the browser's blue list.
          <Select value={(model.stateIso) || undefined} onValueChange={v => edit("stateIso", v)} disabled={!model.countryIso}>
            <SelectTrigger id={id} name="stateIso" aria-describedby={describedBy} aria-invalid={invalid} className="h-11 w-full rounded-xl text-sm">
              <SelectValue placeholder={model.countryIso ? "Select a state" : "—"} />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72 rounded-xl">
              {states.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </WizardField>

      {/* A city list exists for most states, but old drafts and unlisted
          places must remain enterable, so this stays a free-text input with
          a datalist rather than a closed select. */}
      <WizardField label="City" required error={errors.city}>
        {({ id, describedBy, invalid }) => (
          <>
            <input
              id={id} name="city" type="text" list={`${id}-cities`}
              aria-describedby={describedBy} aria-invalid={invalid}
              className={controlClass} value={model.city}
              onChange={e => edit("city", e.target.value)}
            />
            <datalist id={`${id}-cities`}>
              {cities.map(c => <option key={c.value} value={c.value} />)}
            </datalist>
          </>
        )}
      </WizardField>

      <WizardField label="Locality" hint="Optional — area or neighbourhood" error={errors.locality}>
        {({ id, describedBy, invalid }) => (
          <input
            id={id} name="locality" type="text"
            aria-describedby={describedBy} aria-invalid={invalid}
            className={controlClass} value={model.locality}
            onChange={e => onChange("locality", e.target.value)}
          />
        )}
      </WizardField>

      <WizardField
        label={model.countryIso === "IN" ? "PIN code" : "Postal code"} required
        error={errors.pincode}
        hint={model.countryIso === "IN" ? "6 digits" : "3–10 letters, numbers, spaces or hyphens"}
      >
        {({ id, describedBy, invalid }) => (
          <input
            id={id} name="pincode" type="text"
            inputMode={model.countryIso === "IN" ? "numeric" : "text"}
            maxLength={10}
            aria-describedby={describedBy} aria-invalid={invalid}
            className={controlClass} value={model.pincode}
            onChange={e => edit("pincode", e.target.value)}
          />
        )}
      </WizardField>
    </div>
  );
}
