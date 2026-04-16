# Product Vision and Prototype (PVP)
**ROOMLY LGP-25 | 2025/26 | 27 March 2026**

## 1. Startup Mission & Vision
* **Startup Mission:** To make the experience of shared living fair, frictionless, and stress-free by channeling household management into one intelligent platform that adapts to people's real lives.
* **Startup Vision:** A world where every shared home runs like a well-coordinated team.
* **Slogan:** "Where housemates become teammates."

## 2. The Problem We Solve
Shared living is one of the most common realities for students and young professionals today, yet the tools available to manage it remain fragmented and frustrating. Housemates rely on WhatsApp messages to remember who took out the trash, Excel sheets to split bills, sticky notes for groceries, and constant back-and-forth to settle responsibilities and debts. The result is tension, frustration, and wasted time on things that should not define the experience of living together.

* Chores are tracked in group chats and quickly forgotten, leading to recurring conflicts over unfair workload distribution.
* Bills are split manually using spreadsheets or separate apps with no automation, creating unnecessary friction and delays.
* Grocery lists live in phone notes with no shared accountability, cost attribution, or link to the expense system.
* Settling costs require constant manual back-and-forth, even for routine household items.

No single solution today addresses all three of these pillars together. This is the gap Roomly fills.

## 3. Product Vision Statement
For students and young professionals living in shared accommodations, who struggle with fragmented tools and the friction of daily cohabitation, the Roomly app is a shared living operating system that unites chores, expenses, and groceries into one intelligent, AI-powered platform. Unlike the existing scattered tools and verbal agreements, our product provides a central hub that helps housemates manage finances, groceries, and household responsibilities in a fair, simple, and coordinated way.

## 4. Product Vision Board

| Target Group | Needs | Product | Business Goals |
| :--- | :--- | :--- | :--- |
| Students and young professionals sharing accommodation. | A way to minimize conflict, chaos, and stress in unorganized shared homes. | An AI-powered platform that unifies chores, expenses, and groceries into one operating system. | To become the go-to household manager for shared homes, with long-term expansion to families, universities, and residences. |

## 5. Product Value & Differentiation
**Value Proposition**
We deliver what no current solution does: a single, AI-powered platform that allows users to manage chores, expenses, and groceries together, in a way that is intelligent, fair, and tailored to each household. While other tools focus purely on organization, most of them don't actually adapt responsibilities to users' real schedules and routines, and none of them close the loop between who needs something and who pays for it. Roomly is the first product to unify all three pillars of shared living in one unique place.

**Competitive Differentiation**
Roomly's competitive differentiation lies in being designed for real-life shared living, rather than offering isolated solutions to individual problems. Instead of treating expenses, chores, and shopping as separate functions, Roomly brings them together in one intelligent and personalized platform. 

Its value comes from adapting to the actual dynamics of each household: for example, chore allocation can take into account residents' personal calendars, schedules, availability, and preferences, while remaining fair and transparent over time. In the same way, shared shopping list is connected directly to household expenses, making the process more automatic and reducing friction between house members. This combination of integration, personalization, transparency, and real-life adaptability is what sets Roomly apart from existing fragmented alternatives.

Finally, Roomly benefits from a structural first-mover advantage in data. No established dataset exists for household task allocation in shared living environments. By being the first product to operate at scale in this domain, Roomly is uniquely positioned to build a proprietary behavioral dataset that will power increasingly sophisticated AI capabilities over time—capabilities that later entrants to the market will not be able to replicate without going through the same years of real usage.

### Comparison with Existing Solutions

| Dimension | Traditional Tools | Roomly |
| :--- | :--- | :--- |
| **Chore Management** | Manual rotation, equal split regardless of schedule | Smart allocation algorithm adjusted to weekly availability and task difficulty |
| **Expense Splitting** | Manual input, separate app, no payment integration | Auto-split and integration with payments platforms for one-tap settlement |
| **Grocery List** | Shared notes with no cost tracking or attribution | Per-item cost auto-assigned to requester, directly logged into expenses |
| **Personalization** | One-size-fits-all for all household types | Fully customizable rules and settings per household |

## 6. MVP Scope & Functionalities
The MVP focuses on the three core modules that address the most critical friction points in shared living, with smart automation as the differentiating factor from day one.

**Module 1: Smart Chore Distribution**
Users input their weekly availability and schedule (classes, work shifts, personal commitments). A smart allocation algorithm distributes household chores across all housemates, ensuring the workload is balanced by the end of the week while adapting to individual availability and routine. The system does not assign tasks equally; it assigns them fairly, weighing task difficulty, recency of assignment, and household-defined rules. The algorithm is designed to prevent bias towards always assigning tasks to the most available or most efficient member, ensuring long-term balance across the household.
* Smart task allocation based on weekly schedule, task difficulty, and household rules
* Reminders and completion tracking for all housemates
* Fairness Score visible to all members to maintain full transparency
* Light gamification elements to promote motivation and accountability

**Module 2: Expense Management**
An improved Splitwise-style expense tracker where shared costs are logged, automatically split according to household settings, and settled through integrated payment platforms. The goal is to eliminate manual debt management entirely.
* Automatic expense splitting based on configurable household rules
* Live household balance visible to all members in real time
* Integration with payments platforms for one-tap debt settlement (feasibility under evaluation)
* Receipt scanning for quick and automated expense entry

**Module 3: Shared Grocery List**
A real-time shared list where any housemate can add items they need. When someone goes shopping and marks items as purchased, either manually or through a receipt scan, the cost of each item is automatically attributed to whoever requested it and logged directly as an expense. This closes the loop between "I need this" and "I owe for this" without any extra steps.
* Live shared list accessible to all housemates in real time
* Item-level cost attribution to the requester upon purchase
* Receipt scan triggers automatic expense entry via a receipt parsing model
* Purchase history for household reference and tracking

**Key Usage Scenario**
Ana adds milk and yoghurt to the shared Roomly grocery list. Joao is already at the supermarket, opens the app, sees the request, and buys both items. He uploads the receipt, and Roomly automatically assigns the shared item (milk) to the house expense pool and the personal item (yoghurt) to Ana's balance. No manual splitting, no messages, no back-and-forth.

**Out of Scope for MVP**
* Advanced B2B features (university-level and condominium-level management)
* Family mode with customized rules and no expense splitting
* Deeper AI personalization - predictive behavior modelling and preference learning over time
* Third-party calendar integrations beyond manual schedule input

## 7. Requirements (User Stories)
* **US01** - As a user, I want to create an account, so that I can access Roomly with my personal profile.
* **US02** - As a user, I want to customize my account (email, phone number, name, icon color), so that my profile reflects my identity within the household.
* **US03** - As a user, I want to create or connect to a private room to represent my household, so that I have a shared space to manage with my housemates.
* **US04** - As a user, I want to invite people to my household via email or contact, so that all housemates can join the same shared space.
* **US05** - As a user, I want to define what Roomly will manage in my household (Groceries, Chores, Debts), so that the platform is configured around my home's actual needs.
* **US06** - As a user, I want to switch between household types (family house vs university house), so that the platform adapts to my living situation like switching accounts.
* **US07** - As a user, I want to be alerted whenever a person is added to or removed from my household, so that I am always aware of changes in my shared space.
* **US08** - As a user, I want to define my chore preferences and time availability, so that the system assigns me tasks that fit my schedule and preferences.
* **US09** - As a user, I want to access the house chores schedule (AI generated), so that I can see upcoming task assignments without any manual coordination.
* **US10** - As a user, I want to add tasks to the chores list, so that household responsibilities not covered by default can be tracked by everyone.
* **US11** - As a user, I want to make myself "unavailable" in case I must leave the household temporarily, so that chores are not assigned to me during my absence.
* **US12** - As a user, I want to track monthly and weekly expenses, so that I always have a clear view of the household's financial activity.
* **US13** - As a user, I want to include my payments platforms account to receive payments directly, so that debt settlement can happen without leaving the app.
* **US14** - As a user, I want to be alerted about old unpaid debts, so that outstanding balances don't accumulate unnoticed.
* **US15** - As a user, I want to add items to this week's shopping list, so that my grocery needs are visible to whoever is going shopping.
* **US16** - As a user, I want the total cost of the shopping list to be fairly distributed among housemates, so that grocery expenses are split without manual calculation.
* **US17** - As a user, I want to be alerted with "Who will go shopping today?" sent to all household members, so that someone always takes responsibility for the weekly shop.
* **US18** - As a user, I want to list and track house problems or things that need fixing (e.g. leaking bathroom sink), so that maintenance issues are logged and visible to everyone.
* **US19** - As a user, I want to receive a weekly recap of what was done, by whom, and what was not done, so that I have a clear picture of each housemate's contributions.
* **US20** - As a user, I want to check my debts on a weekly and monthly basis, so that I can manage my finances at whatever granularity suits me.
* **US21** - As a user, I want to access this month's household report (each person's expenses and categories), so that the household has a full financial overview at the end of each month.
* **US22** - As a user, I want to access the most recent tasks and chores history (graphics, tables, etc.), so that I can review past contributions and spot patterns over time.
* **US23** - As a user, I want to be alerted about house chores schedule changes or task redistribution, so that I am never caught off guard by a last-minute reassignment.

## 8. Prototype
The high-fidelity prototype illustrates Roomly's main user flows, presented inside a mobile device frame to communicate the intended product experience in a realistic and visually polished way. The prototype was developed progressively: low-fidelity wireframes were used first to validate core flows and interaction logic, and the high-fidelity version was built on top to support usability validation sessions before MVP implementation begins.
* Household creation and member onboarding
* Weekly schedule input and smart chore assignment
* Expense logging, splitting, and balance overview
* Shared grocery list management and purchase attribution
* Fairness Score dashboard and gamification indicators

## 9. Architecture & Technologies
Roomly follows a mobile-first, microservices-based architecture. The system is divided into independent service layers communicating via well-defined APIs, using gRPC for internal service-to-service communication and REST for mobile-backend interactions. This approach enables rapid development during the MVP phase while ensuring modular scalability as the product grows.

**Frontend - React Native**
A single codebase targeting both iOS and Android, significantly reducing UI development effort. React Native was selected because several team members have prior experience with React, minimizing the learning curve, and because it delivers a near-native user experience across both major platforms.

**Backend - Go with gRPC Microservices**
Three independent microservices handle the core domains: Household (member management, rules, and household configuration), Finance (expenses, balances, and debt tracking), and Task (chore assignment, scheduling, and completion tracking). Go was selected for its extremely low memory footprint and high concurrency performance, which translates directly into reduced cloud hosting costs during the MVP. Internal services communicate via gRPC for high-speed, lightweight binary protocol exchange. While introducing microservices at MVP stage carries some complexity overhead, the team accepted this tradeoff for its long-term scalability benefits and the learning value it provides.

**Database - PostgreSQL**
A unified but logically separated relational database guarantees data integrity across all expense tracking, debt management, and task assignment operations. PostgreSQL was selected for its reliability, strong relational data model support, and mature ecosystem.

**Authentication & Notifications**
JWT (JSON Web Tokens) handles secure user authentication and session management. Firebase Cloud Messaging handles push notifications, including task reminders, expense alerts, and grocery list updates.

**Infrastructure**
All services are containerized using Docker, ensuring consistent development environments and straightforward cloud deployment. Go's low resource footprint keeps cloud infrastructure costs minimal during the MVP, which is critical to maintaining a viable economic model at an early stage.

**Smart Allocation - Rule-Based Algorithm (MVP)**
For the MVP, the task allocation engine is a transparent, rule-based algorithm rather than a trained machine learning model. This is a deliberate design choice: the algorithm weighs multiple configurable parameters to produce fair chore distributions without requiring training data or model inference infrastructure.
* **Parameters:** weekly availability, task difficulty, recency of assignment, and custom household rules.
* The algorithm tracks cumulative workload over time and rebalances assignments across subsequent weeks to ensure long-term fairness, not just daily balance.
* Weights are configurable and will be adjusted based on user feedback during the testing phase.
* The Fairness Score is computed and displayed to all household members to ensure full transparency.
* The system is explicitly designed to avoid assigning tasks disproportionately to the most efficient or most available member.

**AI Roadmap - From Rules to Learning**
The long-term vision is to evolve the allocation engine from a rule-based system into a predictive model that learns household patterns, individual routines, and behavioral trends over time. Since no established public datasets exist for household task allocation, the strategy is to collect anonymized behavioral data from early users during the MVP phase and use it to train an initial predictive model in subsequent iterations. Synthetic data generation may also be explored to bootstrap model training before sufficient real-world data is available.

For the MVP, Roomly uses a transparent, rule-based allocation algorithm rather than a machine learning model. This is a deliberate and honest design choice. No public dataset exists for household task allocation in shared living contexts, which means no model can be responsibly trained without first collecting real behavioral data at scale. Roomly's MVP is, in part, a structured data collection opportunity: as users interact with the platform, anonymized behavioral patterns (task completion rates, scheduling preferences, fairness perception, workload trends) are logged and stored. This dataset, built on real usage, will serve as the foundation for training a proprietary predictive model in subsequent iterations. Because no competing product operates in this space at scale, this data becomes a defensible and unique asset that no external dataset or synthetic alternative can fully replicate.

## 10. Development Roadmap
Roomly's development follows an Agile methodology with 15-day sprints. This cadence was chosen over weekly sprints because team members come from different courses with varying timetables, making very short cycles impractical and likely to produce a waterfall-like effect with excessive context switching. With approximately two months of active development available for the MVP, the team plans four full sprints.

**Sprint Structure**
* Sprint length: 15 days
* Number of sprints (MVP phase): 4
* Methodology: Agile Scrum with async stand-ups and bi-weekly sprint reviews

**Sprint Plan**

| Sprint | Focus | Key Deliverables | User Stories |
| :--- | :--- | :--- | :--- |
| **Sprint 1** (Days 1-15) | Foundation & Authentication | Project scaffolding (React Native + Go microservices + PostgreSQL). JWT authentication. Household creation and member onboarding. Basic navigation and UI shell. | 1, 2, 3, 4, 5, 6, 7 |
| **Sprint 2** (Days 16-30) | Chores & Expenses | Rule-based allocation algorithm. Weekly schedule input. Task assignment, reminders, and completion tracking. Expense logging and auto-split logic. Household balance view. | 8, 9, 10, 11, 12, 13, 14 |
| **Sprint 3** (Days 31-45) | Grocery List & Integration | Shared grocery list with real-time sync. Purchase marking and receipt parsing (OCR). Automatic cost attribution and expense entry. Cross-module integration (grocery -> expenses). Fairness Score calculation and display. | 15, 16, 17, 18, 19 |
| **Sprint 4** (Days 46-60) | Polish, Testing & MVP Release | UI/UX refinement. End-to-end usability testing sessions. Bug fixing and performance optimization. Integration with payments platforms exploration. Behavioral data collection layer for future AI training. MVP release preparation. | 20, 21, 22, 23 |

**Post-MVP Iterations**
Following the MVP, subsequent iterations will expand the product scope based on validated user feedback and data collected during real usage:
* Full integration with payments platforms (MBWay or Revolut) for automated debt settlement.
* AI model training using behavioral data collected during MVP to evolve the allocation engine from rule-based to predictive.
* Family mode: no expense splitting, fully customizable task rules, adapted for non-financial shared living contexts.
* B2B expansion: university residences and condominiums with property-level dashboards and per-unit licensing model.
* Premium tier with advanced features such as analytics, calendar integrations, and priority support.
* Proprietary dataset development: behavioral data collected during the MVP phase will be used to train Roomly's first supervised allocation model, creating a data asset that represents a long-term competitive barrier to entry.

## 11. Success Metrics
Roomly's MVP is designed to validate whether a unified shared-living platform can reduce friction and improve fairness in everyday household coordination. The following metrics will guide evaluation at the end of the MVP phase:
* Users complete all three core module flows (chores, expenses, groceries) without external guidance.
* Users report task distribution as fair and balanced during usability testing sessions.
* Users manage expense sharing and grocery list flows intuitively, with no manual workarounds needed.
* Prototype validation sessions produce positive usability feedback across at least 80% of tested flows.
* End-to-end grocery purchase flow (list > purchase > expense attribution) completes correctly without errors.