"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Notice, SelectField, TextAreaField } from "@/components/ui/form";
import { isRedirect } from "@/lib/action-result";
import { useTexts } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { assignWorkOrder } from "@/lib/work-orders/actions";
import type { Person, Teammate } from "@/lib/work-orders/queries";

// The manager chooses a department, compares its people and chooses who leads the work
// and who helps. Nothing is chosen or recommended automatically.
export function AssignForm({
  id,
  version,
  people,
  departments,
  department: savedDepartment,
  member: savedMember,
  team: savedTeam,
  hasStarted,
}: {
  id: string;
  version: string;
  people: Person[];
  departments: [id: string, name: string][];
  department: string;
  member: string;
  team: Teammate[];
  hasStarted: boolean;
}) {
  const t = useTexts();
  const w = t.workOrders;
  const savedHelpers = savedTeam.flatMap(({ member_id }) => member_id ?? []);
  const [department, setDepartment] = useState(savedDepartment);
  const [member, setMember] = useState(savedMember);
  const [chosenHelpers, setHelpers] = useState(savedHelpers);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const listed = people.filter(
    (person) => !department || person.department_ids.includes(department),
  );
  const chosen = listed.find((person) => person.member_id === member && member);
  // Helpers often come from another department, so everybody is listed.
  const possibleHelpers = people.filter(
    (person) => person.member_id && person.member_id !== member,
  );
  // Already in the team, but no longer somebody who could be chosen.
  const formerHelpers = savedTeam.filter(
    ({ member_id }) =>
      member_id !== member &&
      !people.some((person) => person.member_id === member_id),
  );
  const helpers = chosenHelpers.filter((helper) => helper !== member);

  const isMoved = department !== savedDepartment || member !== savedMember;
  const isLeaving = savedHelpers.some(
    (helper) => helper !== member && !helpers.includes(helper),
  );
  const isJoining = helpers.some((helper) => !savedHelpers.includes(helper));
  const needsReason = (savedMember !== "" && isMoved) || isLeaving;
  const canSave = !savedMember || isMoved || isLeaving || isJoining;

  function chooseDepartment(value: string) {
    setDepartment(value);
    const stays = people.some(
      (person) =>
        person.member_id === member &&
        (!value || person.department_ids.includes(value)),
    );
    if (!stays) setMember("");
  }

  const toggleHelper = (value: string) =>
    setHelpers((current) =>
      current.includes(value)
        ? current.filter((helper) => helper !== value)
        : [...current, value],
    );

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setReasonError("");
    if (!member && savedMember) return setError(w.choosePerson);
    if (!member && !department) return setError(w.errors.choose);
    if (needsReason && !reason.trim()) return setReasonError(w.errors.reason);
    setIsSaving(true);
    try {
      const result = await assignWorkOrder(id, version, {
        department,
        member,
        team: member ? helpers : [],
        reason: needsReason ? reason : "",
      });
      setError(result?.error ?? "");
    } catch (failure) {
      if (!isRedirect(failure)) setError(t.offline);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} noValidate className="grid gap-4">
      {error && <Notice tone="danger">{error}</Notice>}
      <SelectField
        label={t.departments.one}
        options={[["", w.noDepartment], ...departments]}
        value={department}
        onChange={(event) => chooseDepartment(event.target.value)}
      />
      <fieldset className="min-w-0">
        <legend className="mb-1.5 font-medium">{w.lead}</legend>
        <div className="grid max-h-120 gap-2 overflow-y-auto p-0.5">
          {listed.map((person) => (
            <Option
              key={person.employee_id}
              name="member"
              value={person.member_id ?? ""}
              isChosen={person === chosen}
              isDisabled={!person.member_id}
              onChoose={setMember}
            >
              <PersonDetails person={person} />
            </Option>
          ))}
          {listed.length === 0 && (
            <p className="text-muted">{w.noCandidates}</p>
          )}
          {!savedMember && department && (
            <Option
              name="member"
              value=""
              isChosen={!member}
              onChoose={setMember}
            >
              {w.personLater}
            </Option>
          )}
        </div>
        <p className="mt-1.5 text-xs text-muted">{w.peopleHint}</p>
      </fieldset>
      {chosen && (chosen.is_away || chosen.availability === "unavailable") && (
        <Notice tone="warning">{w.notAvailable(chosen.name)}</Notice>
      )}
      {member && possibleHelpers.length + formerHelpers.length > 0 && (
        <details open={savedHelpers.length > 0}>
          <summary className="cursor-pointer py-2 font-medium">
            {w.team}: {helpers.length || w.nobody}
          </summary>
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-xs text-muted">{w.teamHint}</legend>
            <div className="grid max-h-120 gap-2 overflow-y-auto p-0.5">
              {formerHelpers.map(({ member_id, name }) => (
                <Option
                  key={member_id}
                  type="checkbox"
                  name="team"
                  value={member_id ?? ""}
                  isChosen={helpers.includes(member_id ?? "")}
                  onChoose={toggleHelper}
                >
                  {name ?? w.unknownPerson}
                </Option>
              ))}
              {possibleHelpers.map((person) => (
                <Option
                  key={person.employee_id}
                  type="checkbox"
                  name="team"
                  value={person.member_id ?? ""}
                  isChosen={helpers.includes(person.member_id ?? "")}
                  onChoose={toggleHelper}
                >
                  <PersonDetails person={person} />
                </Option>
              ))}
            </div>
          </fieldset>
        </details>
      )}
      {hasStarted && savedMember && member && member !== savedMember && (
        <Notice tone="warning">{w.startsAgain}</Notice>
      )}
      {needsReason && (
        <TextAreaField
          label={w.changeReason}
          hint={w.changeReasonHint}
          error={reasonError}
          maxLength={2000}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      )}
      {canSave && (
        <Button type="submit" className="w-full" disabled={isSaving}>
          {isSaving
            ? t.wait
            : savedMember
              ? isMoved
                ? w.changePerson
                : w.saveTeam
              : member || !department
                ? w.assign
                : w.saveDepartment}
        </Button>
      )}
    </form>
  );
}

function Option({
  type = "radio",
  name,
  value,
  isChosen,
  isDisabled = false,
  onChoose,
  children,
}: {
  type?: "radio" | "checkbox";
  name: string;
  value: string;
  isChosen: boolean;
  isDisabled?: boolean;
  onChoose: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex gap-3 rounded-control border border-line p-3",
        isChosen && "border-primary bg-primary-soft",
        isDisabled && "bg-neutral-soft",
      )}
    >
      <input
        type={type}
        name={name}
        className="mt-0.5 size-4 shrink-0 accent-primary"
        value={value}
        checked={isChosen}
        disabled={isDisabled}
        onChange={() => onChoose(value)}
      />
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}

function PersonDetails({ person }: { person: Person }) {
  return (
    <>
      <span className="block font-medium break-words">{person.name}</span>
      {(person.job_title || person.skills.length > 0) && (
        <span className="block text-xs break-words text-muted">
          {[person.job_title, ...person.skills].filter(Boolean).join(" · ")}
        </span>
      )}
      <PersonBadges person={person} />
      {person.member_id && <Workload person={person} />}
    </>
  );
}

function PersonBadges({ person }: { person: Person }) {
  const e = useTexts().employees;
  if (person.member_id && !person.is_away && !person.availability) return null;
  return (
    <span className="mt-1.5 flex flex-wrap gap-2">
      {!person.member_id && <Badge tone="info">{e.noAccount}</Badge>}
      {person.is_away && <Badge tone="warning">{e.away}</Badge>}
      {person.availability && (
        <Badge
          tone={person.availability === "available" ? "success" : "warning"}
        >
          {e.availabilities[person.availability]}
        </Badge>
      )}
    </span>
  );
}

function Workload({ person }: { person: Person }) {
  const { load } = useTexts().workOrders;
  return (
    <span className="mt-1.5 flex flex-wrap gap-x-4 text-xs text-muted tabular-nums">
      <span>
        {load.assigned}: {person.assigned}
      </span>
      <span>
        {load.active}: {person.active}
      </span>
      <span className={cn(person.overdue > 0 && "font-medium text-danger")}>
        {load.overdue}: {person.overdue}
      </span>
    </span>
  );
}
