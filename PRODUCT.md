# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
- React 18 + Vite + Redux Toolkit + React Router + Tailwind CSS.
- three.js through @react-three/fiber and drei.
- Lean backend: Node/Express + Socket.IO + MongoDB (intake), Flask (AI triage) and Django + SQLite (core: teams and resources).
- Runs natively with one command. Docker, Kubernetes and CI files are included for later.

The user chose this stack in conversation; it mirrors the IBM Full Stack Software Developer certificate's courses.

## Users
- **Flood-response coordinators** in a district control room during a disaster. Their job is to read incoming distress requests, prioritise them, merge duplicates, dispatch rescue teams and brief officials.
- **People in distress, or their relatives,** sending an SOS from a phone, often under stress and on a poor connection.
- **The evaluation audience:** the presenter's professor, who judges the project mainly on the front end in a live demo that follows a 12-slide deck.

## Product Purpose
ReliefGrid turns thousands of free-text distress messages into one prioritised rescue plan. Success in the demo means the professor can see the full path working live:
1. A plea arrives.
2. AI triage scores it and shows its reasons.
3. Duplicates merge.
4. The plea appears on a live map.
5. A coordinator assigns a team.
6. A situation report is generated.
7. The system holds up under a simulated surge.

## Positioning
The product is grounded in a real case: the 2018 Kerala floods and keralarescue.in, the Django site volunteers built in about 14 hours. ReliefGrid is a modern answer to the design challenges such a system faces, and each part of it maps to a course skill. Its triage is explainable and runs offline: every priority comes with its reasons.

## Operating Context
- The app is demoed live from the presenter's MacBook. Internet in the room is not guaranteed, so everything must work offline, with no external API keys.
- The demo follows the deck's script:
  1. Start the stack.
  2. Send an SOS.
  3. Fire a 500-message surge.
  4. Assign a rescue team.
  5. Generate the sitrep.
  6. Show the scaling and CI story.
- English only.

## Capabilities and Constraints
- Rule- and lexicon-based triage plus VADER sentiment, producing P1–P4 priorities with reasons and matched spans.
- Duplicate detection using phone number, distance and text similarity.
- A live socket feed, a surge simulator, JWT coordinator login, dispatch and assignment, analytics, a sitrep, and service health.
- The front end must keep working if the services are down, using a demo engine whose simulated data is clearly labelled.
- Pod-scaling visuals are simulated until Kubernetes exists, and must be labelled as simulated.

## Brand Commitments
- The name is ReliefGrid.
- The app must match the existing presentation deck (`../presentation/`):
  - The "Signal Ink" look: ink #0A0B0E, blue #3D7BFF, light blue #7FA8FF, signal red #FF3B3B (emergencies only), amber #FF9F43 and green #3BD671.
  - Condensed display type and mono readout labels.
  - A signal-pulse motif, and radar rings with SOS dots.

## Evidence on Hand
Verified case facts (with sources in `../PLAN.md`):
- 433 deaths (PDNA)
- About 1.4M people displaced
- About 1M people in about 3,200 camps on 21 Aug
- keralarescue.in: MVP in about 14 hours, about 1,500 volunteers, adopted by the State

All request data in the app is synthetic demo data. Don't invent real victims, real phone numbers or new statistics.

## Product Principles
1. Urgency first: the most critical need must always be the most visible thing.
2. Explain every decision: no priority without reasons.
3. Never fail on stage: degrade gracefully and say honestly when data is simulated.
4. Calm under load: a surge should look controlled, not chaotic.

## Accessibility & Inclusion
- Priority is never shown by colour alone; it also carries a label (P1–P4) and an icon.
- Reduced motion is respected.
- The SOS form is mobile-first, with large targets and plain language.
