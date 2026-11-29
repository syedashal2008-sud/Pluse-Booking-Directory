import { addDays, minutesToTime, timeToMinutes, toDateKey } from './conflictEngine.js';

/**
 * Generates realistic, conflict-free sample data anchored relative to today's date
 * so the calendar, KPIs, and booking history are always populated and relevant.
 */
export function createSeedData() {
  const todayKey = toDateKey(new Date());

  const services = [
    {
      id: 'srv-exec',
      name: 'Executive Strategy Consultation',
      category: 'Advisory',
      durationMinutes: 60,
      price: 220,
      specialist: 'Dr. Elena Rostova',
      description: 'Deep-dive roadmap alignment, quarterly priorities, and operational bottleneck review.',
    },
    {
      id: 'srv-arch',
      name: 'Systems Architecture Review',
      category: 'Engineering',
      durationMinutes: 90,
      price: 340,
      specialist: 'Marcus Vance',
      description: 'End-to-end technical audit, scalability assessment, and dependency resilience check.',
    },
    {
      id: 'srv-ux',
      name: 'Product & UX Discovery Workshop',
      category: 'Design',
      durationMinutes: 60,
      price: 195,
      specialist: 'Nadia Lindqvist',
      description: 'Interactive workflow mapping, interface critique, and usability prioritization.',
    },
    {
      id: 'srv-fin',
      name: 'Financial Forecast Briefing',
      category: 'Finance',
      durationMinutes: 45,
      price: 175,
      specialist: 'David Chen',
      description: 'Cash-flow modeling, unit economics calibration, and runway scenario planning.',
    },
    {
      id: 'srv-onb',
      name: 'Client Onboarding & Intake',
      category: 'Operations',
      durationMinutes: 30,
      price: 95,
      specialist: 'Dr. Elena Rostova',
      description: 'Initial scope verification, milestone setup, and stakeholder access briefing.',
    },
    {
      id: 'srv-fol',
      name: 'Milestone Follow-Up Check-In',
      category: 'Advisory',
      durationMinutes: 30,
      price: 110,
      specialist: 'Nadia Lindqvist',
      description: 'Focused progress review, blocker clearance, and next-sprint commitments.',
    },
  ];

  const clients = [
    {
      id: 'cli-101',
      name: 'Claire Bennett',
      email: 'c.bennett@northstarhealth.org',
      phone: '+1 (415) 890-3412',
      organization: 'Northstar Health',
      notes: 'Prefers morning slots before 11:30 AM. Quarterly advisory retainer.',
      createdAt: addDays(todayKey, -45),
    },
    {
      id: 'cli-102',
      name: 'Henrik Solberg',
      email: 'henrik@nordicfreight.io',
      phone: '+1 (206) 542-8871',
      organization: 'Nordic Freight Systems',
      notes: 'Architecture lead overseeing warehouse telemetry migration.',
      createdAt: addDays(todayKey, -38),
    },
    {
      id: 'cli-103',
      name: 'Maya Patel',
      email: 'maya.patel@veridianlabs.com',
      phone: '+1 (650) 319-4409',
      organization: 'Veridian Labs',
      notes: 'Redesigning clinician portal; sends prep deck 24h ahead.',
      createdAt: addDays(todayKey, -30),
    },
    {
      id: 'cli-104',
      name: 'Julian Morales',
      email: 'jmorales@altuscapital.co',
      phone: '+1 (312) 774-2019',
      organization: 'Altus Capital',
      notes: 'Series B financial modeling and quarterly board prep.',
      createdAt: addDays(todayKey, -24),
    },
    {
      id: 'cli-105',
      name: 'Sophie Laurent',
      email: 's.laurent@atelierlumiere.fr',
      phone: '+1 (917) 402-6615',
      organization: 'Atelier Lumière',
      notes: 'Omnichannel checkout UX review.',
      createdAt: addDays(todayKey, -19),
    },
    {
      id: 'cli-106',
      name: 'Tariq Al-Mansoor',
      email: 'tariq@meridianenergy.com',
      phone: '+1 (713) 881-5230',
      organization: 'Meridian Energy Grid',
      notes: 'High-availability SCADA architecture review.',
      createdAt: addDays(todayKey, -14),
    },
    {
      id: 'cli-107',
      name: 'Hannah Brooks',
      email: 'hannah@civicbridge.org',
      phone: '+1 (503) 619-7742',
      organization: 'CivicBridge Foundation',
      notes: 'New program onboarding and Q1 grant budget review.',
      createdAt: addDays(todayKey, -8),
    },
    {
      id: 'cli-108',
      name: 'Lucas Meyer',
      email: 'lucas.meyer@kinetixbio.de',
      phone: '+1 (617) 904-1183',
      organization: 'Kinetix Bio',
      notes: 'Lab workflow optimization & compliance check.',
      createdAt: addDays(todayKey, -5),
    },
  ];

  function makeAppt(id, clientId, serviceId, dayOffset, startTime, status, notes = '') {
    const client = clients.find((c) => c.id === clientId);
    const service = services.find((s) => s.id === serviceId);
    const date = addDays(todayKey, dayOffset);
    const endTime = minutesToTime(timeToMinutes(startTime) + service.durationMinutes);
    return {
      id,
      clientId: client.id,
      clientName: client.name,
      clientEmail: client.email,
      clientPhone: client.phone,
      serviceId: service.id,
      serviceName: service.name,
      specialist: service.specialist,
      price: service.price,
      date,
      startTime,
      endTime,
      durationMinutes: service.durationMinutes,
      status,
      notes,
      createdAt: `${addDays(date, -3)}T10:15:00`,
      updatedAt: `${addDays(date, -1)}T14:30:00`,
    };
  }

  // Carefully arranged non-overlapping slots across past, today, and upcoming days
  const appointments = [
    // Past history (completed & cancelled)
    makeAppt('PB-1021', 'cli-101', 'srv-onb', -6, '09:00', 'completed', 'Completed intake checklist and confirmed Q4 targets.'),
    makeAppt('PB-1022', 'cli-102', 'srv-arch', -5, '10:30', 'completed', 'Delivered infrastructure bottleneck report.'),
    makeAppt('PB-1023', 'cli-104', 'srv-fin', -4, '14:00', 'cancelled', 'Client requested reschedule due to board travel.'),
    makeAppt('PB-1024', 'cli-103', 'srv-ux', -3, '11:00', 'completed', 'Reviewed navigation tree and mobile booking flows.'),
    makeAppt('PB-1025', 'cli-105', 'srv-fol', -2, '15:30', 'completed', 'Signed off checkout accessibility updates.'),
    makeAppt('PB-1026', 'cli-106', 'srv-arch', -1, '09:30', 'completed', 'Completed failover simulation review.'),
    makeAppt('PB-1027', 'cli-108', 'srv-onb', -1, '13:30', 'cancelled', 'Postponed by lab director; slot freed.'),

    // Today's live schedule (non-overlapping slots)
    makeAppt('PB-1028', 'cli-101', 'srv-exec', 0, '09:00', 'completed', 'Reviewed Q1 clinical expansion milestones.'),
    makeAppt('PB-1029', 'cli-103', 'srv-ux', 0, '10:30', 'confirmed', 'Live prototype critique for patient intake flow.'),
    makeAppt('PB-1030', 'cli-104', 'srv-fin', 0, '13:00', 'confirmed', 'Q4 margin & ARR sensitivity walkthrough.'),
    makeAppt('PB-1031', 'cli-107', 'srv-onb', 0, '15:00', 'pending', 'Awaiting signed NDA prior to kickoff.'),
    makeAppt('PB-1032', 'cli-102', 'srv-fol', 0, '16:30', 'confirmed', 'Check-in on API latency benchmarks.'),

    // Upcoming schedule (this week & next week)
    makeAppt('PB-1033', 'cli-106', 'srv-arch', 1, '09:30', 'confirmed', 'Phase 2 telemetry pipeline sign-off.'),
    makeAppt('PB-1034', 'cli-105', 'srv-ux', 1, '13:30', 'pending', 'Confirming European stakeholder attendance.'),
    makeAppt('PB-1035', 'cli-108', 'srv-exec', 2, '10:00', 'confirmed', 'Regulatory readiness planning session.'),
    makeAppt('PB-1036', 'cli-101', 'srv-fol', 2, '14:30', 'confirmed', 'Follow-up on hiring plan and budget.'),
    makeAppt('PB-1037', 'cli-104', 'srv-fin', 3, '11:00', 'confirmed', 'Investor update narrative & metrics audit.'),
    makeAppt('PB-1038', 'cli-107', 'srv-exec', 4, '09:00', 'pending', 'Grant allocation strategy workshop.'),
    makeAppt('PB-1039', 'cli-102', 'srv-arch', 5, '14:00', 'confirmed', 'Multi-region disaster recovery tabletop.'),
    makeAppt('PB-1040', 'cli-103', 'srv-fol', 7, '10:00', 'confirmed', 'Sprint 4 design QA review.'),
  ];

  return { services, clients, appointments };
}
