/**
 * Map a notification payload to an in-app route. Both the inbox list and
 * push-notification taps use this so deep links stay consistent.
 */
export function notificationDestination(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const payload = data as Record<string, unknown>;
  const str = (value: unknown) => (typeof value === 'string' && value ? value : '');

  switch (str(payload.type)) {
    case 'queue': {
      const queueId = str(payload.queue_id);
      return queueId ? `/queue/${queueId}` : null;
    }
    case 'report': {
      const reportId = str(payload.report_id);
      return reportId ? `/reports/${reportId}` : null;
    }
    case 'prescription': {
      const prescriptionId = str(payload.prescription_id);
      return prescriptionId ? `/prescriptions/${prescriptionId}` : null;
    }
    case 'appointment':
      return '/(tabs)/appointments';
    case 'doctor_availability': {
      const doctorId = str(payload.doctor_id);
      return doctorId ? `/doctor/${doctorId}` : null;
    }
    case 'family_invite':
    case 'family_link':
      return '/family';
    default:
      return null;
  }
}
