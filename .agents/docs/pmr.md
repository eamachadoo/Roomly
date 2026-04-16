# ROOMLY - Project Management Report (PMR)
**Intermediate | LGP-25 2025/26 | 7 April 2026**

## 1. Executive Summary
* **Roomly completed the main Review phase foundations:** Project Charter, Product Vision & Prototype, initial MVP definition, high-level roadmap, and success criteria.
* **The project now has a clearer positioning:** a shared living management platform that integrates chores, expenses, and groceries in one system, instead of solving these pain points separately.
* **The team also clarified an important execution decision:** the MVP will rely on a transparent rule-based allocation engine, not a fully trained AI model, in order to stay realistic within the semester timeline.
* **The main concern going into the next phase is execution pressure:** MVP build, testing, and final validation will happen in a short time window, so coordination and scope discipline will be critical.

## 2. Company Overview

### 2.1 Company Description and Organization
Roomly is an academic startup developed in the context of LGP 2025/26. Its purpose is to improve shared household management by centralizing chore distribution, expense sharing, and grocery planning.

The team is multidisciplinary and includes 12 members from:

| Name | Main Role(s) |
| :--- | :--- |
| Margarida Silva (MESG) | Head Project Manager |
| Miguel Silva (MESG) | CEO, Planning Manager |
| Diogo Costa (MESG) | Planning Manager, Documentation, Marketing |
| Luna Cunha (MESG) | Process & Support Manager |
| Eduardo Cunha (MESG) | Process & Support Manager |
| Eduardo Machado (MEIC) | Head Technical Manager |
| Ricardo Ramos (MEIC) | Implementation Manager |
| Bruno Pereira (MEIC) | Implementation |
| Tiago Ferreira (MEIC) | Implementation Manager, Architecture, Design |
| Dinis Galvão (MM) | Design and Test Manager |
| Tiago Teixeira (MM) | Design & Test, Quality & Customer Interface Manager |
| Yuka Sakai (MM) | Design Manager, Quality & Customer Interface |

### 2.2 Status and Main Difficulties Faced
**Current Status**
The project is currently transitioning from the Review Phase to the first technical sprint. We have achieved strong alignment on the MVP scope, focusing on a rule-based allocation engine instead of complex AI to ensure delivery within the academic timeline.

**Feedback Integration**
The following table summarizes the critical feedback received from supervisors and the proactive actions taken by the team to mitigate associated risks:

| Feedback | Risk | Action Taken |
| :--- | :--- | :--- |
| **AI Terminology** | Using "AI" as a buzzword may be misleading to users. | Updated all documentation to specify a lightweight, rule-based approach for the MVP. |
| **Task Allocation Fairness** | Risk of overloading efficient users or creating "injustice". | Calibrated algorithmic weights for impartial arbitration and added a "Fairness Score" metric. |
| **Training Data Security** | Lack of public datasets for household chore models. | Pivoted to use the MVP phase for real-world behavioral data collection to train future models. |
| **Gender Bias Awareness** | Opportunity: Addressing domestic inequality is a market gap. | Refined the core vision to emphasize justice and equality as a primary competitive advantage. |

**Main Difficulties**
The following table highlights the main difficulties found so far during Ideation and Review Phases:

| Main Difficulties | Detail | Impact | Action Taken |
| :--- | :--- | :--- | :--- |
| **Cross-track coordination** | Different working rhythms across management, engineering, and multimedia created alignment friction. | Risk of delays in shared deliverables and handoff gaps between strategy, design, and implementation. | Clearer role ownership and better planning of cross-functional outputs. |
| **Ambitious product vision vs. MVP feasibility** | The concept naturally invites many features: AI, payment integrations, family mode, B2B expansion. | Risk of scope creep and diluted execution. | Refocused MVP on the 3 core modules and moved advanced features to post-MVP or feasibility analysis. |
| **Monetization Strategy** | Difficulty defining a clear and good approach for balancing potential users' attractiveness and profitability. | Risk of pushing away potential users or not being profitable. | Adopt free-only version for MVP relying on collected data. |

### 2.3 Team Coordination and Work Planning
The team uses a hybrid coordination model:
* Management work is organized freely around academic deliverables.
* Technical work is organized in 4 Agile sprints of 15 days.

**Current coordination mechanisms include:** shared task tracking, asynchronous communication, and sprint-based technical planning.
* **What worked:** alignment on core concept, clearer separation between long-term vision and MVP.
* **What needs improvement:** more explicit deadlines for shared deliverables internally, better visibility of dependencies between management and technical work, individual proactivity in approaching unfinished work and communicating with the team, stronger follow-up on unresolved decisions.

## 3. Project Overview

### 3.1 Project Description and Client
Roomly is a mobile application targeting students and young professionals in shared accommodation. The product addresses three core friction points in shared living: chore allocation, expense management, and grocery planning, integrating them into a single platform. The project is developed within the LGP academic framework and is evaluated by academic supervisors at key milestones.

### 3.2 Project Management Practices
To evaluate the project's current health, the team utilized an adapted version of the Project Survival Test. Given that Roomly was in the Review Phase, the criteria were tailored to focus on planning, vision alignment, and risk management rather than execution metrics. This adaptation serves as a "readiness gate" to ensure a solid foundation before entering the Build-Measure-Learn phase. (Full checklist in Annex A).

**Implemented Practices:**
* Task allocation and tracking with sprint-based Agile planning via shared project management spreadsheet.
* Clear project identity, so the team has a solid problem statement and knows exactly who the target audience is.
* Technical readiness, since the tech stack is decided, team skills are assessed, and the development environment (GitHub and tools) is fully set up.
* Everyone has a specific job, and there is a clear schedule in place for hitting milestones.

**Missing or Underperforming Practices:**
* Follow-up on open decisions is informal, with some items remaining unresolved across meetings.
* Internal deadlines for shared deliverables are insufficiently explicit, leading to last-minute effort concentration.
* There is no architecture sketch yet, which could lead to confusion when trying to connect the frontend and backend.

### 3.3 Current Scope Compared to Plan
The MVP scope as defined in the Product Vision and Prototype (PVP) document covers three core modules: Smart Chore Distribution, Expense Management, and Shared Grocery List. The scope has remained consistent since the Project Charter was delivered.

## 4. Risk Overview
The risk register available in Annex B provides a high-level view of the main threats identified for the Roomly project. Risks are assessed on a 1-5 scale for both probability and impact, which then generated an overall risk score (Probability x Impact).

The project's risk profile reveals a high sensitivity to timeline management and algorithmic integrity, where the primary threat is a potential delay in technical development (Score: 20). To safeguard the MVP, the strategy shifts from a feature-heavy launch to a "Core-First" modular approach, prioritizing schedule certainty over secondary scope. Critically, the team is mitigating "expectation inflation" by pivoting from AI terminology to transparent rule-based logic, ensuring that stakeholder trust and perceived fairness remain intact. Ultimately, success hinges on the synchronization between design and dev during the rapid 15-day sprints, as any breakdown in cross-team communication represents the most significant operational bottleneck to a functional delivery.

## 5. Project Plan for the Build-Measure-Learn Phase
The Build-Measure-Learn phase runs for eight weeks, from April 10 to June 5, 2026. This period is structured into four 15-day Agile sprints to ensure a fast and iterative workflow. Our goal is to balance technical development (building the core features) with management tasks like usability testing, marketing, and final project documentation.

**Technical Sprint Plan**

| Sprint | Focus | Key Deliverables | User Stories |
| :--- | :--- | :--- | :--- |
| **Sprint 1** (Days 1-15) | Foundation & Authentication | Project scaffolding (React Native + Go). JWT auth. Household creation and onboarding. Basic navigation and UI shell. | US 1-7 |
| **Sprint 2** (Days 16-30) | Chores & Expenses | Rule-based allocation algorithm. Weekly schedule input. Task assignment and tracking. Expense logging and auto-split. Household balance view. | US 8-14 |
| **Sprint 3** (Days 31-45) | Grocery List & Integration | Shared grocery list with real-time sync. Purchase marking and OCR. Automatic cost attribution. Cross-module integration. Fairness Score. | US 15-19 |
| **Sprint 4** (Days 46-60) | Polish, Testing & MVP Release | UI/UX refinement. End-to-end usability testing. Bug fixing. Payment integration exploration. Behavioural data collection. MVP release. | US 20-23 |

## 6. Lessons Learned - Review Phase

### 6.1 What Went Well
* Product Vision and Prototype (PVP) delivered on time.
* Project Charter strengthened with measurable success criteria.
* Clear framing of rule-based algorithm vs. AI, addressed professor feedback directly.
* Team reached strong alignment on the core concept and the three-module MVP structure.
* Risk register established, providing a shared reference for ongoing decision-making.

### 6.2 What Can Be Improved
* Cross-team contribution to shared deliverables needs clearer ownership and deadlines.
* Management and technical tracks need better synchronization on dependencies and handoff moments.

### 6.3 Actions for the BML Phase
* Establish clear contribution deadlines for all team members per deliverable.
* Clearer tracking of individual contributions and deliveries.
* Schedule regular check-ins to keep the whole team working together.

## 7. Annexes

### 7.1 Annex A - Project Survival Test

**1. Concept & Scope**
* Defined Problem: Is there a clear "Problem Statement" that explains exactly why this app needs to exist? - **YES**
* Minimum Viable Product (MVP): Is there a list of "Must-Haves" vs. "Nice-to-Haves" to prevent scope creep? - **YES**
* User Persona: Has the target audience been defined? (Who is actually going to use this?) - **YES**

**2. Technical Feasibility**
* Tech Stack Selection: Has the team finalized the languages, frameworks, and databases to be used? - **YES**
* Skills Gap Analysis: Does the team already know how to use these technologies, or is there a specific plan to learn them? - **YES**
* Architecture Sketch: Is there a high-level diagram showing how the frontend, backend, and database interact? - **NO**

**3. Academic & Team Planning**
* Role Assignment: Does every team member have a specific title (e.g., Project Manager, Lead Dev, UI Designer)? - **YES**
* Milestone Schedule: Is there a timeline with specific dates for things like "UI Design Finished" or "First Prototype Ready"? - **NO**
* Resource Access: Does the team have access to the necessary APIs, servers, or software licenses needed? - **YES**

**4. Risk & Communication**
* Major Risks Identified: Has the team identified the most likely to cause the project to fail? - **YES**
* Meeting Cadence: Is there a set time each week for the team to sync and update the status? - **NO**
* Version Control Ready: Has the repository (GitHub/GitLab) been initialized and all members added? - **YES**

### 7.2 Annex B - Risk Register

| Category | Risk Description | Prob. (1-5) | Imp. (1-5) | Risk Score (1-25) | Mitigation Plan | Contingency Plan |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Tech / Management** | If technical development is delayed, then the MVP will not be ready for the set deadlines. | 4 | 5 | 20 | Use of 15-day Agile sprints. | Defer "Nice-to-Have" features to ensure core flows are functional. |
| **Strategic** | If "AI" terminology is misused, then the team risks misleading stakeholders/users. | 2 | 4 | 8 | Define the MVP as a "rule-based algorithm" in all documentation. | Issue a technical clarification note in the final project presentation. |
| **Technical** | If algorithm weights are biased, then users will perceive task allocation as unfair. | 3 | 5 | 15 | Calibrate weights for impartial arbitration during Sprint 3. | Implement a manual override feature for household members. |
| **Data** | If real training data is unavailable, then the system cannot evolve into a full AI model. | 3 | 4 | 12 | Use the MVP phase to collect real-world behavioral data. | Create controlled "synthetic data" to simulate household patterns. |
| **External** | If user recruitment fails, then usability validation (SUS score) will be unreliable. | 3 | 4 | 12 | Begin recruitment early; leverage academic/personal networks. | Conduct "hallway testing" with peers for rapid UX feedback. |
| **Team Organization** | If cross-team sync fails, then handoff gaps will occur between design and dev. | 3 | 5 | 15 | Use shared task tracking. | Increase frequency of asynchronous status updates. |