'use strict';
const CATEGORIES = ['medical', 'accident', 'fire', 'crime', 'harassment', 'natural_disaster', 'missing_person', 'other'];
const SEVERITIES = ['low', 'medium', 'high', 'critical'];
const PRIORITY = { low: 1, medium: 2, high: 3, critical: 4 };
const STATUSES = ['pending', 'acknowledged', 'assigned', 'in_progress', 'resolved', 'cancelled'];
const ACTIVE_STATUSES = ['pending', 'acknowledged', 'assigned', 'in_progress'];
const ROLES = ['user', 'responder', 'admin'];

// Allowed lifecycle transitions. Who may perform each is enforced in requestService.
const TRANSITIONS = {
  pending: ['acknowledged', 'assigned', 'cancelled'],
  acknowledged: ['assigned', 'in_progress', 'resolved', 'cancelled'],
  assigned: ['in_progress', 'resolved', 'cancelled'],
  in_progress: ['resolved', 'cancelled'],
  resolved: [],
  cancelled: [],
};
module.exports = { CATEGORIES, SEVERITIES, PRIORITY, STATUSES, ACTIVE_STATUSES, ROLES, TRANSITIONS };
