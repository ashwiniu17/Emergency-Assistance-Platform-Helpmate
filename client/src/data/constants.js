import { HeartPulse, Car, Flame, ShieldAlert, Siren, CloudLightning, UserSearch, CircleHelp } from 'lucide-react';

export const CATEGORIES = [
  { value: 'medical', label: 'Medical', icon: HeartPulse, hint: 'Injury, illness, collapse' },
  { value: 'accident', label: 'Accident', icon: Car, hint: 'Road or workplace' },
  { value: 'fire', label: 'Fire', icon: Flame, hint: 'Fire or smoke' },
  { value: 'crime', label: 'Crime', icon: ShieldAlert, hint: 'Theft, assault, threat' },
  { value: 'harassment', label: 'Harassment', icon: Siren, hint: 'Feeling unsafe' },
  { value: 'natural_disaster', label: 'Natural disaster', icon: CloudLightning, hint: 'Flood, quake, storm' },
  { value: 'missing_person', label: 'Missing person', icon: UserSearch, hint: 'Someone cannot be found' },
  { value: 'other', label: 'Other', icon: CircleHelp, hint: 'Anything else urgent' },
];
export const SEVERITIES = [
  { value: 'low', label: 'Low', hint: 'Not urgent, need advice' },
  { value: 'medium', label: 'Medium', hint: 'Need help soon' },
  { value: 'high', label: 'High', hint: 'Serious, needs help now' },
  { value: 'critical', label: 'Critical', hint: 'Life at risk' },
];
export const STATUS_LABEL = { pending: 'Waiting', acknowledged: 'Acknowledged', assigned: 'Responder assigned', in_progress: 'In progress', resolved: 'Resolved', cancelled: 'Cancelled' };
export const STATUS_ORDER = ['pending', 'acknowledged', 'assigned', 'in_progress', 'resolved'];
export const categoryOf = (v) => CATEGORIES.find((c) => c.value === v) || CATEGORIES[CATEGORIES.length - 1];
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const ROLE_LABEL = { user: 'Member', responder: 'Responder', admin: 'Admin' };
