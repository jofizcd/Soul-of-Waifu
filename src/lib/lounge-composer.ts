export interface ComposerSubmitSnapshot {
  submitted: string;
  draftAfterSubmit: string;
}

export function beginComposerSubmit(input: string): ComposerSubmitSnapshot {
  const submitted = (input || '').trim();
  return {
    submitted,
    draftAfterSubmit: submitted ? '' : input,
  };
}

export function draftToRestore(
  submitted: string,
  currentDraft: string,
  sameRoom: boolean,
): string | null {
  if (!submitted || !sameRoom) return null;
  if ((currentDraft || '').length > 0) return null;
  return submitted;
}
