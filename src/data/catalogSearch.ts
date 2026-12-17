export function fold(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
}

// Whole words beat substrings, so "água" finds the water station before a waterslide.
export function searchRank(name: string, query: string, subcategory?: string) {
  const title = fold(name);
  if (title === query) return 5;
  const services: Record<string,string> = { agua:'water', esgoto:'sewage', energia:'energy', lixo:'waste', internet:'telecom' };
  if (subcategory && services[query] === subcategory) return 4.5;
  if (title.startsWith(query + ' ')) return 4;
  const words = title.split(/[^a-z0-9]+/);
  if (query.split(' ').every(term=>words.includes(term))) return 3;
  if (title.startsWith(query)) return 2;
  return title.includes(query) ? 1 : 0;
}
