"use client";

import { useRouter } from "next/navigation";
import { useBonDrafts } from "@/components/use-bon-drafts";
import { bonDraftSchema, draftSnapshot, type BonDraft } from "@/lib/bon-drafts";
import { CitySuggestField } from "@/components/city-suggest-field";
import options from "@/data/bon-pilotage-options.json";
import {
  CONVOY_CATEGORIES,
  createNextItineraryRow,
  dateTimeSummary,
  flowSteps,
  getPrefixSuggestions,
  pilotCountLabel,
  submitError,
  syncItineraryBoundaries,
  uniqueValues,
  validateFlowStep,
  type StepId,
} from "@/components/bon-pilotage-flow-utils";
import { MAX_ITINERARY_ROWS } from "@/lib/constants";
import { createEmptySubmissionMemory } from "@/lib/form-memory";
import {
  buildPreviewData,
  createEmptyItineraryRow,
  createInitialDraft,
  filterFilledItineraryRows,
} from "@/lib/format";
import type { ItineraryDraftRow, SubmissionDraft, SubmissionMemory } from "@/lib/types";
import { type FormEvent, type MouseEvent, useEffect, useRef, useState } from "react";

type Status =
  | { type: "idle" }
  | { type: "success"; message: string }
  | { type: "error"; message: string };

type TextField = Extract<Exclude<keyof SubmissionDraft, "itinerary" | "pilotNames">, string>;

import { useUnsavedChanges } from "@/components/use-unsaved-changes";
import { pilotKey, pilotChoices } from "@/lib/pilot-names";

const pilotOptions = options.pilotes.map((pilot) => pilot.prenom);

function SummaryRow({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="review-row">
      <span className="review-label">{label}</span>
      <span className="review-value">{value || "-"}</span>
    </div>
  );
}

function SuggestionChips({ items, onPick }: { items: string[]; onPick: (value: string) => void }) {
  if (items.length === 0) return null;

  return (
    <div className="suggestion-stack">
      <span className="suggestion-title">Suggestions</span>
      <div className="suggestion-row">
        {items.map((item) => (
          <button key={item} className="suggestion-chip" type="button" onClick={() => onPick(item)}>
            {item}
          </button>
        ))}
      </div>
    </div>
  );
}

export function BonPilotageAppV2({ assignedPilot, employeeId, teammates = [] }: { assignedPilot?: string; employeeId?: string; teammates?: string[] }) {
  const router = useRouter();
  const choices = pilotChoices([...(assignedPilot ? [assignedPilot] : []), ...teammates, ...pilotOptions]);
  function newDraft() {
    const initial = createInitialDraft();
    return assignedPilot ? { ...initial, pilotName: assignedPilot, pilotNames: [assignedPilot] } : initial;
  }
  const [draft, setDraft] = useState<SubmissionDraft>(newDraft);
  const [memory, setMemory] = useState<SubmissionMemory>(() => createEmptySubmissionMemory());
  const [status, setStatus] = useState<Status>({ type: "idle" });
  const [currentStep, setCurrentStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitting = useRef(false);
  const [isReviewConfirmed, setIsReviewConfirmed] = useState(false);
  const drafts = useBonDrafts(employeeId);
  const [activeDraftId, setActiveDraftId] = useState<string>();
  const [savingDraft, setSavingDraft] = useState(false);
  const [showDrafts, setShowDrafts] = useState(false);
  const [baseline, setBaseline] = useState(() => draftSnapshot(draft, currentStep));
  const dirty = draftSnapshot(draft, currentStep) !== baseline;

  useUnsavedChanges(dirty, "Les modifications du bon ne sont pas sauvegardées. Quitter cette page ?");
  const [pilotSearch, setPilotSearch] = useState("");
  const search = pilotKey(pilotSearch);
  const visiblePilots = choices.filter(name =>
    draft.pilotNames.includes(name) || pilotKey(name).includes(search)
  );
  const previousStep = useRef(currentStep);
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (previousStep.current !== currentStep) {
      previousStep.current = currentStep;
      window.scrollTo({ top: 0 });
    }
    if (status.type !== "idle") feedback.current?.scrollIntoView({ block: "nearest" });
  }, [currentStep, status]);

  const step = flowSteps[currentStep];
  const previewData = buildPreviewData(draft);
  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === flowSteps.length - 1;
  const progress = ((currentStep + 1) / flowSteps.length) * 100;
  const transporters = uniqueValues([
    ...options.transporteurs,
    ...memory.suggestions.transporter,
  ]);
  const cities = uniqueValues([
    ...options.villesCourantes,
    ...memory.suggestions.departureCity,
    ...memory.suggestions.arrivalCity,
  ]);

  useEffect(() => {
    let ignore = false;

    async function loadMemory() {
      try {
        const response = await fetch("/api/memory", { method: "GET" });
        const result = (await response.json()) as { ok?: boolean; memory?: SubmissionMemory };
        if (!ignore && response.ok && result.ok && result.memory) setMemory(result.memory);
      } catch {
        if (!ignore) setMemory(createEmptySubmissionMemory());
      }
    }

    loadMemory();
    return () => {
      ignore = true;
    };
  }, []);

  function clearStatus() {
    setStatus((current) => (current.type === "idle" ? current : { type: "idle" }));
  }

  function resetForm(force = false) {
    if (!force && dirty && !window.confirm("Les modifications non sauvegardées seront perdues. Commencer un nouveau bon ?")) return;
    const initial = newDraft();
    setBaseline(draftSnapshot(initial, 0));
    setActiveDraftId(undefined);
    setPilotSearch("");
    setDraft(initial);
    setCurrentStep(0);
    setIsReviewConfirmed(false);
    setStatus({ type: "idle" });
  }

  async function saveDraft() {
    if (savingDraft || isSubmitting) return;
    const id = activeDraftId ?? window.crypto.randomUUID();
    const parsed = bonDraftSchema.safeParse({
      id, draft, step: currentStep, updatedAt: new Date().toISOString(),
    });
    if (!parsed.success) {
      setStatus({ type: "error", message: "Impossible de sauvegarder ce brouillon. Vérifiez la longueur des champs." });
      return;
    }
    setSavingDraft(true);
    try {
      const result = await drafts.save(parsed.data);
      if (!result.ok) {
        setStatus({ type: "error", message: "Sauvegarde impossible. Ne fermez pas cette page avant de réessayer." });
        return;
      }
      setBaseline(draftSnapshot(draft, currentStep));
      setActiveDraftId(id);
      setStatus({ type: "success", message: result.synced ? "Brouillon sauvegardé sur votre compte. Aucun bon transmis." : "Brouillon sauvegardé sur cet appareil. Aucun bon transmis." });
    } finally { setSavingDraft(false); }
  }

  function resumeDraft(record: BonDraft) {
    if (dirty && !window.confirm("Les modifications non sauvegardées seront perdues. Reprendre ce brouillon ?")) return;
    const restored = assignedPilot
      ? { ...record.draft, pilotNames: pilotChoices([assignedPilot, ...record.draft.pilotNames]), pilotName: pilotChoices([assignedPilot, ...record.draft.pilotNames]).join(", ") }
      : record.draft;
    setBaseline(draftSnapshot(restored, record.step));
    setPilotSearch("");
    setDraft(restored);
    setCurrentStep(record.step);
    setActiveDraftId(record.id);
    setIsReviewConfirmed(false);
    setShowDrafts(false);
    clearStatus();
  }

  async function deleteDraft(record: BonDraft) {
    if (!window.confirm("Supprimer définitivement ce brouillon ?")) return;
    setSavingDraft(true);
    try {
      const result = await drafts.remove(record.id);
      if (!result.ok) {
        setStatus({ type: "error", message: "Suppression impossible. Réessayez." });
        return;
      }
      if (record.id === activeDraftId) resetForm(true);
      setStatus({ type: "success", message: employeeId && !result.synced
        ? "Brouillon supprimé sur cet appareil. La suppression sur le compte sera retentée lors de la prochaine connexion."
        : "Brouillon supprimé." });
    } finally { setSavingDraft(false); }
  }

  function invalidateReview() {
    setIsReviewConfirmed(false);
  }

  function updateTextField(field: TextField, value: string) {
    clearStatus();
    invalidateReview();
    setDraft((current) => {
      const next = { ...current, [field]: value } as SubmissionDraft;
      // Only update the boundary the user actually edited. Other partial itinerary
      // rows (including today's arrival when the final arrival is unknown) stay intact.
      const itinerary = next.itinerary.map(row => ({ ...row }));
      if (itinerary.length) {
        const first = itinerary[0], last = itinerary[itinerary.length - 1];
        if (field === "pickupDate") first.date = value;
        if (field === "pickupTime") first.departureTime = value;
        if (field === "departureCity") first.departureCity = value;
        if (field === "endDate" && itinerary.length > 1) last.date = value;
        if (field === "endTime") last.arrivalTime = value;
        if (field === "arrivalCity") last.arrivalCity = value;
      }
      next.itinerary = itinerary;
      return next;
    });
  }

  function togglePilot(pilotName: string) {
    clearStatus();
    invalidateReview();
    setDraft((current) => {
      const pilotNames = current.pilotNames.includes(pilotName)
        ? current.pilotNames.filter((name) => name !== pilotName)
        : [...current.pilotNames, pilotName];
      return { ...current, pilotNames, pilotName: pilotNames.join(", ") };
    });
  }

  function updateItinerary(index: number, field: keyof ItineraryDraftRow, value: string) {
    clearStatus();
    invalidateReview();
    setDraft((current) => {
      const itinerary = [...current.itinerary];
      itinerary[index] = { ...itinerary[index], [field]: value };
      return { ...current, itinerary };
    });
  }

  function addItineraryRow() {
    clearStatus();
    invalidateReview();
    setDraft((current) => {
      if (current.itinerary.length >= MAX_ITINERARY_ROWS) return current;
      const itinerary = current.itinerary.map((row) => ({ ...row }));
      const lastIndex = itinerary.length - 1;
      // Keep any completed intermediate stop when adding the next day.
      const previous = itinerary[lastIndex];
      itinerary.push({ ...createNextItineraryRow(current), departureCity: previous?.arrivalCity ?? "" });
      return { ...current, itinerary };
    });
  }

  function removeItineraryRow(index: number) {
    clearStatus();
    invalidateReview();
    setDraft((current) => {
      const itinerary = current.itinerary.length === 1
        ? [createEmptyItineraryRow({ date: current.pickupDate })]
        : current.itinerary.filter((_, rowIndex) => rowIndex !== index);
      return { ...current, itinerary };
    });
  }

  function reuseMainRoute() {
    if (draft.itinerary.length > 1 && !window.confirm("Remplacer toutes les lignes de trajet par le trajet principal ?")) return;
    clearStatus();
    invalidateReview();
    setDraft((current) => syncItineraryBoundaries({
      ...current,
      itinerary: [createEmptyItineraryRow({
        date: current.pickupDate,
        departureCity: current.departureCity,
        departureTime: current.pickupTime,
        arrivalCity: current.arrivalCity,
        arrivalTime: current.endTime,
      })],
    }));
  }

  function goToStep(stepId: StepId) {
    clearStatus();
    setIsReviewConfirmed(false);
    const index = flowSteps.findIndex((item) => item.id === stepId);
    if (index >= 0) setCurrentStep(index);
  }

  function nextStep() {
    const error = validateFlowStep(step.id, draft);
    if (error) {
      setStatus({ type: "error", message: error });
      return;
    }
    clearStatus();
    setCurrentStep((index) => Math.min(index + 1, flowSteps.length - 1));
  }

  function confirmReview(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();

    for (const item of flowSteps) {
      if (item.id === "review") break;
      const error = validateFlowStep(item.id, draft);
      if (error) {
        goToStep(item.id);
        setStatus({ type: "error", message: error });
        return;
      }
    }

    setIsReviewConfirmed(true);
    setStatus({ type: "success", message: "Résumé validé. Tu peux maintenant transmettre le bon." });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || savingDraft) return;

    if (!isReviewConfirmed) {
      setStatus({
        type: "error",
        message: "Valide d'abord le résumé avant de transmettre le bon.",
      });
      return;
    }

    for (const item of flowSteps) {
      if (item.id === "review") break;
      const error = validateFlowStep(item.id, draft);
      if (error) {
        goToStep(item.id);
        setStatus({ type: "error", message: submitError(error) });
        return;
      }
    }

    submitting.current = true;
    setIsSubmitting(true);
    setStatus({ type: "idle" });

    const normalizedDraft = syncItineraryBoundaries({ ...draft, pilotName: draft.pilotNames.join(", ") });
    const payload = {
      ...normalizedDraft,
      itinerary: filterFilledItineraryRows(normalizedDraft.itinerary),
      ...(assignedPilot && { additionalPilots: draft.pilotNames.slice(1) }),
    };

    try {
      const response = await fetch("/api/submissions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(assignedPilot ? { "X-Pilotage-Employee-Form": "1" } : {}),
        },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { ok?: boolean; message?: string; memory?: SubmissionMemory };
      if (!response.ok || !result.ok) throw new Error(result.message || "La soumission a échoué.");
      if (result.memory) {
        const incoming = result.memory.suggestions;
        setMemory((current) => ({
          ...current,
          suggestions: {
            ...current.suggestions,
            transporter: uniqueValues([...incoming.transporter, ...current.suggestions.transporter]).slice(0, 8),
            departureCity: uniqueValues([...incoming.departureCity, ...current.suggestions.departureCity]).slice(0, 8),
            arrivalCity: uniqueValues([...incoming.arrivalCity, ...current.suggestions.arrivalCity]).slice(0, 8),
          },
        }));
      }
      let cleanup = "";
      if (activeDraftId) {
        const removed = await drafts.remove(activeDraftId);
        if (!removed.ok || (employeeId && !removed.synced)) cleanup = " Le brouillon a été transmis ; sa suppression synchronisée reste à confirmer.";
      }
      resetForm(true);
      setStatus({ type: "success", message: (result.message || "Le bon a été enregistré.") + cleanup });
      if (assignedPilot) router.refresh();
    } catch (error) {
      const message = error instanceof Error && !(error instanceof TypeError)
        ? error.message
        : "La transmission est indisponible. Les données saisies sont conservées.";
      setStatus({ type: "error", message });
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  function renderField(options: {
    field: TextField;
    label: string;
    type?: "text" | "date" | "time";
    values?: string[];
    placeholder?: string;
    optional?: boolean;
  }) {
    const value = draft[options.field] as string;
    const values = uniqueValues(options.values || []);
    const listId = `${options.field}-list`;

    return (
      <div className="field">
        <label htmlFor={options.field}>
          {options.label}{options.optional ? <span className="field-optional"> facultatif</span> : null}
        </label>
        <input
          id={options.field}
          type={options.type || "text"}
          list={values.length > 0 ? listId : undefined}
          value={value}
          placeholder={options.placeholder}
          autoComplete="off"
          onChange={(event) => updateTextField(options.field, event.target.value)}
        />
        {values.length > 0 ? <datalist id={listId}>{values.map((item) => <option key={item} value={item} />)}</datalist> : null}
        {values.length > 0 ? <SuggestionChips items={getPrefixSuggestions(values, value)} onPick={(item) => updateTextField(options.field, item)} /> : null}
      </div>
    );
  }

  function renderStep() {
    switch (step.id) {
      case "pilots":
        return (
          <section className="question-card">
            <span className="question-kicker">{pilotCountLabel(draft.pilotNames.length)}</span>
            <h2 className="question-title">{step.title}</h2>
            <p className="question-description">{assignedPilot
              ? "Votre nom est déjà sélectionné. Ajoutez les pilotes qui vous accompagnent."
              : step.description}</p>
            <input className="question-input" type="search" aria-label="Rechercher un pilote"
              placeholder="Rechercher un pilote" value={pilotSearch}
              onChange={event => setPilotSearch(event.target.value)}
              onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
            {search && !choices.some(name => pilotKey(name).includes(search)) &&
              <p role="status" className="question-helper">Aucun pilote trouvé.</p>}
            <div className="pilot-grid">
              {visiblePilots.map((pilotName) => {
                const selected = draft.pilotNames.includes(pilotName);
                return (
                  <button key={pilotName} className={`pilot-card${selected ? " pilot-card-active" : ""}`} type="button" aria-pressed={selected} disabled={pilotName === assignedPilot} onClick={() => togglePilot(pilotName)}>
                    <span className="pilot-name">{pilotName}</span>

                  </button>
                );
              })}
            </div>
          </section>
        );
      case "convoy":
        return (
          <section className="question-card">
            <span className="question-kicker">Convoi</span>
            <h2 className="question-title">{step.title}</h2>
            <p className="question-description">{step.description}</p>
            <div className="route-grid">
              {renderField({ field: "transporter", label: "Transporteur", values: transporters, placeholder: "Rechercher ou saisir" })}
              {renderField({ field: "vehicleRegistration", label: "Immatriculation TR/SR", placeholder: "AB-123-CD", optional: true })}
            </div>
            <div className="suggestion-stack">
              <span className="suggestion-title">Catégorie de convoi</span>
              <div className="suggestion-row">
                {CONVOY_CATEGORIES.map((category) => (
                  <button key={category} className={`suggestion-chip${draft.convoyCategory === category ? " pilot-card-active" : ""}`} type="button" onClick={() => updateTextField("convoyCategory", category)}>
                    {category}
                  </button>
                ))}
              </div>
            </div>
            {renderField({ field: "driverName", label: "Chauffeur", placeholder: "Nom du chauffeur" })}
          </section>
        );
      case "timing":
        return (
          <section className="question-card">
            <span className="question-kicker">Mission</span>
            <h2 className="question-title">{step.title}</h2>
            <p className="question-description">{step.description}</p>
            <div className="route-grid">
              {renderField({ field: "pickupDate", label: "Date prise en charge", type: "date" })}
              {renderField({ field: "pickupTime", label: "Heure prise en charge", type: "time" })}
              {renderField({ field: "endDate", label: "Date fin de convoi", type: "date" })}
              {renderField({ field: "endTime", label: "Heure fin de convoi", type: "time" })}
              <CitySuggestField id="departureCity" label="Ville départ" value={draft.departureCity} localSuggestions={cities} onChange={(value) => updateTextField("departureCity", value)} />
              <CitySuggestField id="arrivalCity" label="Ville arrivée" value={draft.arrivalCity} localSuggestions={cities} onChange={(value) => updateTextField("arrivalCity", value)} />
            </div>
          </section>
        );
      case "itinerary":
        return (
          <section className="question-card">
            <span className="question-kicker">Trajets</span>
            <h2 className="question-title">{step.title}</h2>
            <p className="question-description">{step.description}</p>
            <div className="route-toolbar"><div className="route-total">{previewData.totalKm || 0} km cumulés</div><div className="route-toolbar-actions"><button className="inline-action" type="button" onClick={reuseMainRoute}>Reprendre le trajet</button><button className="inline-action" type="button" onClick={addItineraryRow} disabled={draft.itinerary.length >= MAX_ITINERARY_ROWS}>Ajouter une ligne</button></div></div>
            <div className="route-list">{draft.itinerary.map((row, index) => <div className="route-card" key={`route-${index}`}><div className="route-card-head"><span className="route-index">Ligne {index + 1}</span><button className="ghost-inline" type="button" onClick={() => removeItineraryRow(index)}>Supprimer</button></div><div className="route-grid">
              <div className="field"><label htmlFor={`itinerary-date-${index}`}>Date</label><input id={`itinerary-date-${index}`} type="date" value={row.date} onChange={(event) => updateItinerary(index, "date", event.target.value)} /></div>
              <div className="field"><label htmlFor={`itinerary-km-${index}`}>km</label><input id={`itinerary-km-${index}`} type="number" min="0" step="1" value={row.km} onChange={(event) => updateItinerary(index, "km", event.target.value)} /></div>
              <CitySuggestField id={`itinerary-departure-${index}`} label="Départ" value={row.departureCity} localSuggestions={cities} onChange={(value) => updateItinerary(index, "departureCity", value)} />
              <div className="field"><label htmlFor={`itinerary-departure-time-${index}`}>Heure départ</label><input id={`itinerary-departure-time-${index}`} type="time" value={row.departureTime} onChange={(event) => updateItinerary(index, "departureTime", event.target.value)} /></div>
              <CitySuggestField id={`itinerary-arrival-${index}`} label="Arrivée" value={row.arrivalCity} localSuggestions={cities} onChange={(value) => updateItinerary(index, "arrivalCity", value)} />
              <div className="field"><label htmlFor={`itinerary-arrival-time-${index}`}>Heure arrivée</label><input id={`itinerary-arrival-time-${index}`} type="time" value={row.arrivalTime} onChange={(event) => updateItinerary(index, "arrivalTime", event.target.value)} /></div>
            </div></div>)}</div>
          </section>
        );
      case "observations":
        return <section className="question-card"><span className="question-kicker">Observation</span><h2 className="question-title">{step.title}</h2><p className="question-description">{step.description}</p><label className="question-label" htmlFor="observations">Notes libres</label><textarea id="observations" className="question-textarea" value={draft.observations} onChange={(event) => updateTextField("observations", event.target.value)} placeholder="Remarques, circulation, consignes..." /></section>;
      case "review":
        return (
          <section className="question-card review-card"><span className="question-kicker">Résumé</span><h2 className="question-title">{step.title}</h2><p className="question-description">{step.description}</p><div className="review-grid">
            <div className="review-block"><div className="review-block-head"><h3>Pilotes</h3><button className="ghost-inline" type="button" onClick={() => goToStep("pilots")}>Modifier</button></div><SummaryRow label="Sélection" value={draft.pilotNames.join(", ")} /><SummaryRow label="Nombre" value={pilotCountLabel(draft.pilotNames.length)} /><SummaryRow label="Numéro de bon" value={draft.bonNumber} /></div>
            <div className="review-block"><div className="review-block-head"><h3>Convoi</h3><button className="ghost-inline" type="button" onClick={() => goToStep("convoy")}>Modifier</button></div><SummaryRow label="Transporteur" value={draft.transporter} /><SummaryRow label="Immatriculation" value={draft.vehicleRegistration || "-"} /><SummaryRow label="Catégorie" value={draft.convoyCategory} /><SummaryRow label="Chauffeur" value={draft.driverName} /></div>
            <div className="review-block"><div className="review-block-head"><h3>Dates</h3><button className="ghost-inline" type="button" onClick={() => goToStep("timing")}>Modifier</button></div><SummaryRow label="Prise en charge" value={dateTimeSummary(draft.pickupDate, draft.pickupTime)} /><SummaryRow label="Fin de convoi" value={dateTimeSummary(draft.endDate, draft.endTime)} /></div>
            <div className="review-block"><div className="review-block-head"><h3>Villes</h3><button className="ghost-inline" type="button" onClick={() => goToStep("timing")}>Modifier</button></div><SummaryRow label="Départ" value={draft.departureCity} /><SummaryRow label="Arrivée" value={draft.arrivalCity} /></div>
            <div className="review-block review-block-wide"><div className="review-block-head"><h3>Trajets</h3><button className="ghost-inline" type="button" onClick={() => goToStep("itinerary")}>Modifier</button></div><div className="review-route-list">{filterFilledItineraryRows(draft.itinerary).map((row, index) => <div className="review-route" key={`review-route-${index}`}><div className="review-route-main"><strong>{row.date}</strong> {row.departureCity} ({row.departureTime}) {"->"} {row.arrivalCity} ({row.arrivalTime})</div><div className="review-route-km">{row.km} km</div></div>)}</div><div className="review-total">Total calculé : {previewData.totalKm || 0} km</div></div>
            <div className="review-block review-block-wide"><div className="review-block-head"><h3>Observations</h3><button className="ghost-inline" type="button" onClick={() => goToStep("observations")}>Modifier</button></div><p className="review-notes">{draft.observations || "Aucune observation renseignée."}</p></div>
            <div className="review-block review-block-wide"><h3>Envoi</h3><p className="review-notes">La transmission du bon exige la validation du résumé.</p><div className="review-total">{isReviewConfirmed ? "Résumé validé" : "Résumé à valider"}</div></div>
          </div></section>
        );
      default:
        return null;
    }
  }

  const primaryFooterAction = isLastStep
    ? isReviewConfirmed
      ? <button className="button" type="submit" disabled={isSubmitting || savingDraft}>{isSubmitting ? "Transmission en cours…" : "Transmettre le bon"}</button>
      : <button className="button" type="button" onClick={confirmReview} disabled={isSubmitting || savingDraft}>Valider le résumé</button>
    : <button className="button" type="button" onClick={nextStep} disabled={isSubmitting || savingDraft}>Continuer</button>;

  return (
    <main className="app-shell">
      <section className="app-frame">
        <header className="app-topbar">
          <div className="app-brand-row">
            <h1 className="app-kicker">Bon de pilotage</h1>
            <div className="app-header-actions">
              <button className="top-reset-button" type="button" onClick={() => resetForm()} disabled={isSubmitting || savingDraft}>Nouveau bon</button>
            </div>
          </div>
          <div className="app-meta">
            <span className="app-step-label">Étape {currentStep + 1} / {flowSteps.length}</span>
            <div className="progress-track" aria-hidden="true"><span className="progress-fill" style={{ width: `${progress}%` }} /></div>
          </div>
        </header>
        <section className="draft-panel" aria-label="Brouillons">
          <div className="draft-panel-header">
            <button type="button" className="ghost-button" onClick={() => setShowDrafts(value => !value)} aria-expanded={showDrafts} disabled={!drafts.ready || savingDraft || isSubmitting}>
              Mes brouillons ({drafts.records.length})
            </button>
            <span className="draft-current">{dirty ? "Non sauvegardé" : activeDraftId ? "Enregistré" : ""}</span>
          </div>
          {showDrafts && <div className="draft-list">
            {!drafts.records.length && <p>Aucun brouillon enregistré.</p>}
            {drafts.records.map(record => <div className="draft-item" key={record.id}>
              <div><strong>{record.draft.transporter || "Bon sans transporteur"}</strong>
                <span>{record.draft.bonNumber} · {record.draft.pickupDate || "Date à compléter"}</span>
                <span>Modifié le {new Date(record.updatedAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</span>
                <span>{[record.draft.departureCity, record.draft.arrivalCity].filter(Boolean).join(" → ") || "Trajet à compléter"}</span>
              </div>
              <div className="draft-item-actions">
                <button className="ghost-button" type="button" disabled={savingDraft || isSubmitting} onClick={() => resumeDraft(record)}>Reprendre</button>
                <button className="ghost-button" type="button" disabled={savingDraft || isSubmitting} onClick={() => deleteDraft(record)}>Supprimer</button>
              </div>
            </div>)}
          </div>}
        </section>
        {status.type === "success" ? <div ref={feedback} role="status" className="status status-success">{status.message}</div> : null}
        {status.type === "error" ? <div ref={feedback} role="alert" className="status status-error">{status.message}</div> : null}
        <form className="question-flow" onSubmit={handleSubmit}>
          <div className="question-stage" key={step.id}>{renderStep()}</div>
          <div className="visually-hidden" aria-hidden="true"><label htmlFor="website">Ne pas remplir</label><input id="website" tabIndex={-1} autoComplete="off" value={draft.website} onChange={(event) => updateTextField("website", event.target.value)} /></div>
          <footer className="app-footer">
            <div className="footer-actions footer-actions-vertical draft-footer">
              {primaryFooterAction}
              <button className="ghost-button draft-save" type="button" onClick={saveDraft} disabled={savingDraft || isSubmitting || !drafts.ready}>{savingDraft ? "Sauvegarde…" : "Enregistrer le brouillon"}</button>
              {!isLastStep && <button className="ghost-button draft-skip" type="button" disabled={savingDraft || isSubmitting} onClick={() => { clearStatus(); setCurrentStep(index => Math.min(index + 1, flowSteps.length - 1)); }}>Compléter plus tard</button>}
              {!isFirstStep && <button className="ghost-button draft-back" type="button" onClick={() => { clearStatus(); setIsReviewConfirmed(false); setCurrentStep((index) => Math.max(index - 1, 0)); }} disabled={isFirstStep || isSubmitting || savingDraft}>Précédent</button>}
            </div>
          </footer>
        </form>
      </section>
    </main>
  );
}
