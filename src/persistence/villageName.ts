/** The kampung's name on this device. A Google account also keeps it online (`village_names`). */
const KEY = 'kampung-kita-name';

export const readVillageName = (): string => {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
};

export function writeVillageName(name: string): void {
  try {
    localStorage.setItem(KEY, name);
  } catch {
    // without storage it is simply asked again next visit
  }
}
