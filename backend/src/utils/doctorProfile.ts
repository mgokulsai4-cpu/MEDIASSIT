export function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function isPlaceholderDoctorName(value: unknown): boolean {
  const name = cleanText(value);
  return name.length < 4 || /^(dr\.?|doctor)$/i.test(name);
}

/** A doctor is safe to show only when the profile has a real name and specialty. */
export function isPlaceholderDoctor(doctor: {
  name?: unknown;
  specialization?: unknown;
  department?: unknown;
}): boolean {
  if (isPlaceholderDoctorName(doctor.name)) return true;
  return !cleanText(doctor.specialization) || !cleanText(doctor.department);
}
