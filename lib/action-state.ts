export type ActionState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  // Bumped on every submission so the UI can react to repeated identical results.
  nonce?: number;
} | null;

export const fail = (error: string, fieldErrors?: Record<string, string>): ActionState => ({
  ok: false,
  error,
  fieldErrors,
  nonce: Date.now(),
});

export const success = (): ActionState => ({ ok: true, nonce: Date.now() });
