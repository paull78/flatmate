// The phone note's rule (spec demo): no fine pointer (no mouse or trackpad) anywhere on the device, whatever its width.
export function needsPhoneNote(matchMedia: (query: string) => { matches: boolean }): boolean {
  return !matchMedia("(any-pointer: fine)").matches;
}
