/** Fills `{key}` placeholders in config copy: `fill("Chat with {name}", { name: "Mila" })`. */
export function fill(template: string, values: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}
