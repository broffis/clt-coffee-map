export function cityLabel(cityId: string): string {
  return cityId
    .replace(/^[a-z]{2}-/i, "")
    .replace(
      /(^|[\s-])(\p{L})/gu,
      (_match, separator: string, letter: string) =>
        separator.concat(letter.toUpperCase()),
    );
}
