# Gemini Groups/Friends/Direct Chat Source Parity Audit

**Audit date:** 2026-11-28  
**Scope:** Static, read-only comparison. No application code, tests, SQL, or Production data were changed.

## 1. Executive Summary

The original source was found at [`geminigroupsource`](../geminigroupsource). It is a 6,369-line React/JSX prototype. Its Groups, Friends, Direct Chat, notification and supporting experiences are primarily local-state demonstrations backed by seeded data; no Supabase, HTTP, or browser-storage integration was found in the source.

Study Sakha has real Supabase-backed group membership, group messaging, friend requests, privacy/blocking, and Direct Chat paths. Parity is mixed: the core group/friend/chat workflows are substantially connected, while several prototype interactions remain UI-only or are implemented differently. Particularly material gaps are the empty group-member directory, local-only poll voting/goals/check-ins/learning content, group-message reply context not being sent to the server, group-message reporting being a toast, and chat attachments persisting metadata without an upload path.

### Counts

The audit defines one auditable feature as one distinct user-visible capability/workflow represented by a matrix row. The total is **40**; categories and sub-capabilities are grouped where they form one user workflow. All 40 are auditable from the source; none were excluded as unverifiable.

| Status | Count | Share of 40 |
|---|---:|---:|
| FULLY IMPLEMENTED | 16 | 40.0% |
| PARTIALLY IMPLEMENTED | 12 | 30.0% |
| UI ONLY | 4 | 10.0% |
| BACKEND ONLY | 0 | 0.0% |
| MISSING | 2 | 5.0% |
| DIFFERENT IMPLEMENTATION | 6 | 15.0% |
| NOT VERIFIABLE | 0 | 0.0% |

“Fully implemented” means the current code contains a connected counterpart for the scoped capability; it is **not** a claim of runtime or Production verification. SQL definitions and client wiring were inspected statically. Realtime delivery, actual RLS behavior, Production object state, mobile rendering and E2E behavior were not exercised in this audit.

## 2. Original Gemini Source Inventory

The source is one React/JSX application, with seeded arrays and handlers in the same file. Relevant source anchors:

- Seeded groups, friends, requests, discovery results, notifications and goals: lines 122, 633, 747, 782, 841 and 901.
- Main application state and handlers: `StudySakhaApp` at 1515; group creation at 1896; simulated message actions at 2027–2123; group send at 2156; member controls at 2250–2292; polls at 2318–2403; goals/resources/check-ins at 2407–2617; friend, request, profile and DM handlers at 2638–2862.
- Rendered app areas: community dashboard at 2885; group detail at 3448; direct chat at 4143; student search at 4264; student profile at 4408; notification center at 4575; secondary Home/Library/AI/Profile screens at 4736.
- The source’s bundled UI components, message composer/search, sheets and other shared visuals appear before the main app component (lines 65–1514).

### Feature inventory by requested area

| Area | Features actually present in the source |
|---|---|
| A. Groups | Community dashboard; seeded group cards; search/exam filtering; create-group form; group overview/detail; invite friends; group tabs. |
| B. Group Details | Overview and tabbed detail presentation; group-level content and member sections. |
| C. Group Chat | Channel-like chat presentation; composer; local message search; simulated messages; quoted replies; message action menu; attachment previews; polls. |
| D. Group Members | Seeded member directory, roles, search/filter, moderator/admin actions, buddy/mentor concepts. |
| E. Live Study | Learn-together/session cards with local join state; not a verified multi-user live room service. |
| F. Goals | Group/personal goal cards, goal progress and pledges in local state. |
| G. Learn Together | Doubts/questions, answers, subject filters, PYQ/quiz/flashcard-style learning content and local interactions. |
| H. Events | No distinct Events screen, event-management flow, or persisted event service was found; excluded from the feature denominator. |
| I. Group Insights | Progress/leaderboard-style summaries and study statistics from prototype data. |
| J. Friends | Seeded friends list, study partners, friend profile and local remove/partner actions. |
| K. Friend Requests | Seeded incoming/outgoing requests; local send, accept/reject/cancel flows. |
| L. Friend Search | Find-students search and exam/category filters over seeded catalog data. |
| M. Friend Profile | Student profile view with prototype data and actions. |
| N. Direct Messages | Open a conversation with a friend; seeded conversation/messages. |
| O. Direct Chat | Composer, local search and simulated reply flow. |
| P. Message Reactions | Local reaction toggles for messages. |
| Q. Message Actions | Copy, reply, edit/delete, pin and other local menu actions where shown. |
| R. Attachments and Media | Local attachment selection/preview and message metadata; no upload service. |
| S. Notifications | Seeded notification feed, read/clear actions, preferences and quiet-hours controls. |
| T. Privacy and Blocking | Local discoverability/request/privacy controls, block/unblock and report affordances. |
| U. Supporting functionality | Toasts, profile/settings views, Home/Library/Sakha AI/Profile secondary navigation and simulated sync/status affordances. |

### Prototype data/backend classification

The seeded data constants above and local `useState` handlers form the prototype’s data model. Group create, message send, poll vote, goals/check-ins, friend requests, block/report and notifications mutate local component state or show simulated feedback. No SQL schema, RLS policy, RPC, Realtime channel, Supabase client, upload/storage API, HTTP request or persistent browser-storage path was found in `geminigroupsource`. These prototype interactions therefore establish UX intent, not backend behavior.

## 3. Current Study Sakha Feature Inventory

- The authenticated `Groups` route is typed in [`lib/navigation.ts`](../lib/navigation.ts#L11) and mounted by [`App.tsx`](../App.tsx#L195). The screen is [`GroupsScreen.tsx`](../screens/GroupsScreen.tsx#L1359).
- Group discovery, creation, invites and group data use [`groupRooms.ts`](../lib/groupRooms.ts); the screen also subscribes to group/membership and message changes (GroupsScreen lines 1775–2006).
- The existing Groups surface mounts [`FriendsCommunity`](../components/groups/FriendsCommunity.tsx#L30) and [`DirectChatView`](../components/groups/DirectChatView.tsx#L42); social data/RPC wrappers are in [`studyFriends.ts`](../lib/studyFriends.ts#L80).
- `FriendsCommunity` loads the dashboard, runs remote search, handles request actions, and exposes privacy/block/profile actions. `DirectChatView` fetches conversation history, subscribes to INSERT/UPDATE/DELETE Realtime changes, and sends or mutates messages.
- Group Chat is backed by `study_group_messages` and `send_study_group_message`; reactions and edit/delete/pin have RPC paths. The message send handler does **not** pass its `threadMessage` reply ID to `sendStudyGroupMessage`.
- GroupsScreen’s goals/events/learn/resources/member/notification state includes screen-local state. The member directory currently filters an empty `GroupMemberRecord[]` (line 4894), and the buddy pane also uses an empty array (line 5000 onward). These are not evidence of live member records.
- `StoreProvider` provides signed-in identity, but the inspected Groups/Friends/Direct Chat flows use dedicated Supabase service functions for their server data rather than persisting the prototype’s community state in the global store.

## 4. Complete Feature Parity Matrix

Evidence uses `geminigroupsource:<line>` and current relative file paths with line anchors. “FULLY” and other statuses describe static code parity only, not runtime verification.

| # | Feature | Gemini Source | Study Sakha Implementation | Status | Evidence / reason |
|---:|---|---|---|---|---|
| 1 | Community dashboard, top-level tabs and navigation | Community dashboard with Groups/Friends/Requests/discover at 2885–3447 | Groups/Friends/Requests inside the existing Groups route | DIFFERENT IMPLEMENTATION | `GroupsScreen.tsx:1359–1380,3479,5454`; same destination capability, but a React Native route and backend-backed tabs rather than the prototype shell. |
| 2 | Group listing, discovery and filters | Seeded groups and filters at 122, 1523–1527, 2885–3140 | Backend group list plus Explore/query | FULLY IMPLEMENTED | `GroupsScreen.tsx:1410–1430,1775–1783`; `groupRooms.ts:343`; DB group discovery/membership is outside the chat migration. |
| 3 | Create a group | Local creation handler/form at 1896 and dashboard | Create form calls the existing group service | FULLY IMPLEMENTED | `GroupsScreen.tsx:2171–2210,6327`; `groupRooms.ts:343`; database RPC/service path. |
| 4 | Join a group / invite-link join | Local group/member state at 2124–2156 and group detail | Join modal and invite-token flow call Supabase services | FULLY IMPLEMENTED | `GroupsScreen.tsx:6165`; `groupRooms.ts:319,331`; RLS/RPC contract is inspected in group migrations. |
| 5 | Group detail and content tabs | Group detail at 3448–4142, with prototype tabs | Group detail uses the current scrollable detail-tab implementation | DIFFERENT IMPLEMENTATION | `GroupsScreen.tsx:3591,3759–3763`; same detail purpose, but broader and differently structured sections. |
| 6 | Member directory, roles and administration | Seeded member cards and local moderator/admin controls at 2250–2292 | Member screen exists, but directory and buddy data are explicitly empty arrays | PARTIALLY IMPLEMENTED | `GroupsScreen.tsx:4892–5012`; visible UI has no live directory records, and prototype actions are not all connected to backend member administration. |
| 7 | Invite a friend to a group | Select/invite a member in local group state at 2210–2292 | Generates a secure, revocable invite link to share; does not directly invite a selected friend | DIFFERENT IMPLEMENTATION | `GroupsScreen.tsx:2287,5990–6065`; `groupRooms.ts:229`; link issuance is server-backed, while the interaction differs from the prototype. |
| 8 | Group chat channels | Prototype chat at 3448–3615 | Channel selector and channel-specific history | FULLY IMPLEMENTED | `GroupsScreen.tsx:1555–1560,4020–4075`; `groupRooms.ts:570–608`. |
| 9 | Send/receive group messages | Local messages and simulated response at 1948–2156 | Server send/load plus message Realtime handlers | FULLY IMPLEMENTED | `GroupsScreen.tsx:1926–2006,2867–3005`; `groupRooms.ts:570–655`; `202611260002_study_group_chat_messages.sql:4–57`. |
| 10 | Search group messages | Local message/file filter at source 1332–1426 | Client-side search over loaded messages | PARTIALLY IMPLEMENTED | Source `1332–1426`; `GroupsScreen.tsx:1599–1600,4020`; current history is paged, so search does not establish a server-wide search over unloaded history. |
| 11 | Unread indicators and pinned messages | Source message badges/actions at 2027–2123 | Unread counts are screen state; pin toggles through RPC | PARTIALLY IMPLEMENTED | `GroupsScreen.tsx:1558–1559,3147–3174,4070`; SQL update RPC in `202611280002...sql:753–808`. Persistence of unread state is not shown. |
| 12 | Replies/thread context | Quoted reply block and local reply action at 1067, 2027–2123 | Group composer shows reply preview, but sending omits `replyToId`; Direct Chat has no reply UI | PARTIALLY IMPLEMENTED | `GroupsScreen.tsx:2888–2995,4050–4070`; `groupRooms.ts:610–650` accepts `replyToId`; `DirectChatView.tsx:139–176` sends plain text. |
| 13 | Message edit/delete/copy/pin/bookmark actions | Local message action handlers at 2027–2123 | Group/Direct edit/delete/pin/copy paths; no full parity for prototype bookmarks/actions | PARTIALLY IMPLEMENTED | `GroupsScreen.tsx:2888–2925,4050–4100`; `DirectChatView.tsx:175–236`; `groupRooms.ts:663–676`, `studyFriends.ts:222–245`. |
| 14 | Group/direct message reactions | Local toggles in source message handlers | Group and Direct reaction RPCs; Direct UI exposes a single 👍 action | PARTIALLY IMPLEMENTED | Source `2027–2123`; `GroupsScreen.tsx:3147–3174`; `DirectChatView.tsx:230–233`; migrations `202611280002...sql:659–751`, `202611280003...sql:109–157,511–570`. |
| 15 | Chat attachments and media | Local picker/preview and metadata at source 1010–1300, 1948–2156 | Group picker records metadata; direct composer has no attachment UI; no chat Storage upload was found | PARTIALLY IMPLEMENTED | `GroupsScreen.tsx:2950–3100,4037–4092`; `GroupChatComposer.tsx:20–35`; `groupRooms.ts:610–650`; migration columns are JSONB metadata only. |
| 16 | Poll creation and voting | Local poll form/vote/close at 2318–2403 | Poll-like message rendering/state exists, but voting is local; no server poll-vote operation is wired | UI ONLY | `GroupsScreen.tsx:3121–3145`; group message migration stores a `poll jsonb`, but there is no poll-specific persistence/RPC in the inspected service. |
| 17 | Shared resources/library | Local group resource actions at 2407–2437 | Attachments can be saved into screen-local resources; no group resource persistence path shown | PARTIALLY IMPLEMENTED | `GroupsScreen.tsx:3099–3118,3890–3970`; local `resources` state at 1564. |
| 18 | Group goals and pledges | Local goals and pledges at 2477–2517 | Goal tab and controls use component state; no corresponding service/database write found | UI ONLY | `GroupsScreen.tsx:1549–1552,4133–4215`; no goal RPC/table path in the inspected service/migrations. |
| 19 | Manual study check-ins | Local check-in creation at 2517–2617 | Prototype-specific manual check-in UI/workflow is not connected; group room activity sync is a different automated activity path | UI ONLY | Source `2517–2617`; current automatic activity service `groupRooms.ts:457–518` is not the manual check-in workflow. |
| 20 | Live study/session join | Local session-card join state around source 2885–3447 and 4736–4890 | Supabase-backed interactive Study Rooms/Hall with focus-session integration | DIFFERENT IMPLEMENTATION | `GroupsScreen.tsx:1410–1515,2227–2250,3927`; `groupRooms.ts` room services. A backend live-room system replaces the prototype toggle. |
| 21 | Learn Together questions, answers and study modules | Local doubt/quiz/PYQ/flashcard flows at source 2477–2617 and group detail | Learn tab and content interactions exist in screen-local state; no persistence/service wiring found for these prototype modules | UI ONLY | `GroupsScreen.tsx:1558–1568,3760`; local state is not evidence of shared persistent content. |
| 22 | Group insights/progress | Seeded progress and leaderboard-style UI at source 2885–3447 | Some room insights/activity are server-backed; several member/leaderboard values remain UI/static | PARTIALLY IMPLEMENTED | `GroupsScreen.tsx:1578–1585,5073`; `groupRooms.ts:457–518`; the prototype’s broader summary is not fully represented by a live group analytics feed. |
| 23 | Friends list and friend records | Seeded friends at 633 and dashboard at 2885–3447 | Loads actual friends dashboard and supports remove | FULLY IMPLEMENTED | `FriendsCommunity.tsx:42–110,268–350`; `studyFriends.ts:80–96,131–138`. |
| 24 | Find/search students | Seeded discovery at 782 and search screen at 4264–4407 | Debounced server-side search via RPC | FULLY IMPLEMENTED | `FriendsCommunity.tsx:60–85,149–228`; `studyFriends.ts:99–106`; migration `202611280002...sql:190–248`. |
| 25 | Send/cancel friend requests | Local request handlers at 2638–2755 | Supabase send/respond actions and dashboard refresh | FULLY IMPLEMENTED | `FriendsCommunity.tsx:80–110,195–300`; `studyFriends.ts:108–128`; SQL functions at `202611280002...sql:249–373`. |
| 26 | Accept/reject incoming requests | Local accept/reject at source 2638–2755 | Request controls call server RPC | FULLY IMPLEMENTED | `FriendsCommunity.tsx:195–300`; `studyFriends.ts:118–128`; migration `202611280002...sql:315–373`, hardening `202611280004...sql:158–237`. |
| 27 | Friend/student profile | Full seeded profile at source 4408–4574 | Profile sheet opens from a friend/search/request record, with a narrower data set | PARTIALLY IMPLEMENTED | `FriendsCommunity.tsx:39–41,235–267`; source `4408–4574`; no equivalent full study-progress/profile workflow is evidenced. |
| 28 | Remove a friend | Local remove at source 2638–2755 | Server remove RPC and dashboard reload | FULLY IMPLEMENTED | `FriendsCommunity.tsx:270–350`; `studyFriends.ts:131–138`; migration `202611280002...sql:374–393`. |
| 29 | Open a direct conversation | Local open from friend/profile at source 2638–2862 | Gets/creates a server conversation and mounts Direct Chat | FULLY IMPLEMENTED | `GroupsScreen.tsx:3479,5454`; `FriendsCommunity.tsx` chat callback; `studyFriends.ts:170–178`; migration `202611280002...sql:473–516`. |
| 30 | Send/receive direct messages | Local DM handler and simulated reply at source 2638–2862 | Fetch/send plus INSERT/UPDATE/DELETE Realtime subscription | FULLY IMPLEMENTED | `DirectChatView.tsx:52–137,139–176`; `studyFriends.ts:180–220`; migration `202611280004...sql:291–368`. Static inspection only; no runtime claim. |
| 31 | Direct chat message search | Local search at source 1332–1426 and 4143–4263 | Filters messages loaded in the current conversation | FULLY IMPLEMENTED | `DirectChatView.tsx:74–80,255–264`; search is local and scoped to fetched message history. |
| 32 | Direct message copy/edit/delete/pin | Local actions at source 2027–2123 and 2638–2862 | Current action sheet calls clipboard and server-authorized update RPCs | FULLY IMPLEMENTED | `DirectChatView.tsx:175–236`; `studyFriends.ts:222–235`; migration `202611280002...sql:810–875`, hardened by `202611280003...sql:420–490`. |
| 33 | Direct message reactions | Local reactions at source 2027–2123 | Server mutation exists; current visible action is a single fixed emoji | PARTIALLY IMPLEMENTED | `DirectChatView.tsx:230–233`; `studyFriends.ts:237–245`; `202611280003...sql:511–570`. |
| 34 | Direct Chat attachments/media | Source attachment composer/preview supports DMs | No attachment picker/render/upload path in `DirectChatView`; schema has an attachment metadata field | MISSING | `DirectChatView.tsx:139–176,250–380`; `studyFriends.ts:192–220`; `202611280002...sql:67–80`. |
| 35 | Community notification preferences and quiet hours | Seeded feed, preferences, quiet-hours controls at source 4575–4735 and 6205–6290 | Groups-local notifications start empty and have local actions; no equivalent community quiet-hours/preferences wiring in this screen | MISSING | `GroupsScreen.tsx:1588–1589,5361–5430`; centralized app notification settings are a separate feature and do not establish parity for the source’s community preference workflow. |
| 36 | Friend privacy, block and unblock | Local privacy/block state at source 1547–1554 and 2846–2862 | Privacy RPC, block/unblock RPC, dashboard lists and UI | FULLY IMPLEMENTED | `FriendsCommunity.tsx:497–554`; `studyFriends.ts:140–168`; migration `202611280002...sql:30–49,394–472`. |
| 37 | Report user/message | Local report affordance at source 4434 and 6134–6205 | Direct reports call `report_study_chat`; group-message action only displays a toast | PARTIALLY IMPLEMENTED | `DirectChatView.tsx:230–233`; `GroupsScreen.tsx:4050–4070`; SQL report table/RPC in `202611280003...sql:158–258`. |
| 38 | Manual sync/status affordance | Prototype local/simulated sync/status at source 2885–3447 and 4736–4890 | Server refresh/Realtime and service-level sync, not the same manual-sync interaction | DIFFERENT IMPLEMENTATION | `GroupsScreen.tsx:1775–1788,1926–2006`; prototype has no persistence/network service. |
| 39 | Secondary Home/Library/Profile navigation | Source secondary screens at 4736–6362 | Equivalent native app routes/screens already exist | FULLY IMPLEMENTED | `App.tsx:193–220`; `lib/navigation.ts:11–20`; source `4736–6362`. Content and implementation differ outside this social feature scope. |
| 40 | Sakha AI entry | Prototype local/canned AI surface in secondary screens | Current Sakha AI uses the authenticated server/Gemini implementation | DIFFERENT IMPLEMENTATION | Source `4736–6362`; `SakhaAIScreen.tsx:25,189–205`, `lib/geminiChat.ts:163–190`, `server/gemini.js`. The capability exists with a different functioning backend. |

### Totals and percentage method

Percentages use 40 as the denominator (one row equals one auditable capability). No source features were excluded as unverifiable. Rows that bundle related operations (for example message actions) are counted once; therefore totals describe the defined feature inventory, not individual buttons or source lines.

## 5. Missing Features

1. **Direct Chat attachments/media** — the current direct composer accepts text only. Database attachment JSON is not an implemented upload or rendering path.
2. **Community notification preferences/quiet hours** — the prototype’s community notification preferences do not have a corresponding connected workflow in the current Groups community screen. The app-wide notification feature is separate.

## 6. Partially Implemented Features

- Group member directory and administration: current UI uses empty arrays; the prototype’s seeded member actions do not equate to live members.
- Group-message search only searches loaded pages; history is paginated.
- Unread counts are local state; message pin is server-backed.
- Replies show local context but the send handler does not pass `reply_to_id`; Direct Chat has no reply UI.
- Message actions have backend coverage, but not every prototype action/bookmark capability is represented.
- Reactions reach RPCs, but Direct Chat exposes only one fixed reaction; Group UI performs an optimistic update.
- Group attachment metadata is persisted but there is no object-storage upload path; direct attachment UI is absent.
- Group resources, progress/insights and full profile data have partial representations.
- Group-message reports are not submitted to the report RPC; the UI only toasts. Direct Chat report submission is connected.

## 7. UI-only Features

- Poll voting and local poll changes.
- Goals/pledges.
- Manual study check-ins.
- Learn Together doubts/quiz/PYQ/flashcard modules.

The Group Chat schema can store a poll JSON payload, but no server-backed vote operation is wired from the current poll interaction. An existing JSON column alone is not feature parity.

## 8. Backend-only Features

No backend-only source feature was counted. The current schema includes chat reports and reaction data paths, but Direct Chat uses these in UI; the group report control is not connected. Server-side entitlement and RPC authorization are security controls, not user-facing prototype features.

## 9. Functional Workflow Comparison

“Tests” lists available tests; “Execution” is **not run in this audit**. RLS and Realtime cells are based on code/migration inspection, not live verification.

| Workflow | UI present? | Navigation connected? | State connected? | Supabase operation / RLS | Realtime by inspection? | Loading/error state? | Tests available |
|---|---|---|---|---|---|---|---|
| Create group | Yes | Yes, existing Groups route | Form to group service | Create service/RPC; existing group authorization contract | Group list refresh/subscription, not create delivery claim | Yes, handler feedback | `groupRooms.join`, `groupInvitesAndSync` |
| Join group | Yes | Yes | Join/invite state to service | Join/invite service; group membership policies | Membership subscription present | Yes | `groupRooms.join`, `groupInvitesAndSync` |
| Leave group | No explicit source workflow found; excluded | — | — | Current service exposes leave | No claim | — | `groupRooms.join` |
| View group details | Yes | Internal detail state | Selected group/tabs | Group data backend; several tabs local | Group updates subscribed | Partial | `groupChatFullscreenRedesign` |
| Manage members | Source UI; current list is empty | Internal tab | Not connected to live member records | No complete member-admin UI operation traced | No | Partial/empty state | No focused member-admin suite found |
| Send/receive group messages | Yes | Group detail → chat | Service + screen state | RPC/table under member RLS; migration defines read/insert grants | INSERT/UPDATE/DELETE handlers are registered in GroupsScreen | Yes, load/send errors and retries | `groupRealtimeSubscription`, `groupChatFullscreenRedesign`, `groupChatAndFocusDecoupling` |
| Search group messages | Yes | Within chat | Local filter of loaded messages | No search RPC | Not applicable | Search state present | Group chat suites |
| Use group tabs/actions | Yes | Internal detail tabs | Mixed backend and local | Only relevant services call Supabase; goals/polls/events are not made persistent by tab presence | Varies | Varies | `groupChatFullscreenRedesign` |
| Send friend request | Yes | Friends search/request tabs | Dashboard reload after RPC | `send_study_friend_request`; authenticated RPC/RLS definitions | No dedicated friend-request subscription established in component | Action feedback; search/dashboard errors | `studyFriendsCommunity` |
| Accept/reject/cancel requests | Yes | Requests tab | RPC and dashboard reload | `respond_study_friend_request`; hardened in 004 | No dedicated request subscription established | Action feedback | `studyFriendsCommunity`, `chatSecurityRemediation` |
| Remove friend | Yes | Friends tab | RPC and dashboard reload | `remove_study_friend` | No | Action feedback | `studyFriendsCommunity` |
| Search/view friends | Yes | Friends tab/profile sheet | Dashboard + search RPC | `get_study_friends_dashboard`, `search_study_users` | No friend-list subscription found here | Loading, retry and error paths | `studyFriendsCommunity` |
| Open direct conversation | Yes | Friend row → Direct Chat | Get/create conversation RPC | Participant/entitlement/friendship/block authorization in SQL | Conversation creation is RPC; message Realtime follows | Loading/error | `directChatView`, `chatSecurityRemediation` |
| Send/receive direct messages | Yes | Direct Chat | RPC + message state | `send_study_direct_message`; security-hardened migration | INSERT/UPDATE/DELETE subscription registered | Loading/send errors | `directChatView`, `chatSecurityHardening`, `chatSecurityRemediation` |
| Edit/delete direct messages | Yes | Message action sheet | RPC + local reconciliation | Sender/participant checks in RPC | UPDATE/DELETE listeners | Action errors/toast | `directChatView`, security suites |
| React to messages | Yes | Message action | RPC + local state | Reaction RPC and RLS | No reaction subscription in DirectChatView | Error toast; no claimed rollback | `directChatView`, security suites |
| Handle notifications | Prototype and Groups-local UI exist | Group screen internal state; app notification route separate | Groups-local list begins empty | Friend acceptance notification insert exists in hardening SQL; not wired into this local list | Main notification system has its own subscriptions; not proof for Groups-local list | Empty state present | `notificationCentre`, `notifications`, social suites |
| Handle attachments/media | Group picker only | Composer/action sheet | Metadata/local URI | No chat upload/storage operation found | Message row may sync metadata only | Picker error handling | Group chat UI suite; no attachment storage integration test found |
| Privacy and blocking | Yes | Friends privacy sheet | RPC-backed | Privacy/block RPCs and RLS in migration | No presence subscription shown | Action errors and loading feedback | `studyFriendsCommunity`, security suites |
| Report content | Direct report connected; group action is toast | Direct action sheet / group message sheet | Direct RPC only | `report_study_chat` exists; group UI does not call it | No | Direct error toast | `directChatView`, `chatSecurityHardening` |

## 10. UI and Design Differences

- **Structure:** the source is a dense web prototype with a broad dashboard and modal/sheet interactions. The current app is a mobile-first native screen with internal tabs and separate Friends/Direct Chat components.
- **Cards, tabs, buttons, dialogs:** both expose cards, filters and sheets, but their hierarchy and interaction contracts differ. Presence of an equivalent visual control does not demonstrate backend parity.
- **Responsive behavior:** current code uses React Native layouts, safe-area/keyboard components and tablet-width branches. No device/browser visual comparison was performed in this audit.
- **Icons/typography/color:** prototype uses web-oriented Lucide/Tailwind classes; current components use Lucide React Native and app theme/SSDS bridge tokens. The screen also contains custom inline styles; this audit does not certify complete SSDS conformance.
- **Loading/errors/empty states:** `FriendsCommunity` has loading, retry and error handling. `DirectChatView` has conversation/send errors. The Group-local notification panel has an empty state; group member arrays are empty rather than loaded data. Prototype state changes often show simulated toast feedback.
- **Interaction parity:** prototype local mutations can look complete while being non-persistent. The React Native implementation is more connected for core friend/direct/group chat, but several prototype-style tabs remain local state or lack equivalent controls.

## 11. Backend and Database Parity

### Group Chat schema and access

[`202611260002_study_group_chat_messages.sql`](../supabase/migrations/202611260002_study_group_chat_messages.sql#L1) defines `study_group_messages` with UUID primary key, `group_id` FK to `study_groups`, `channel_id`, `user_id` FK to `auth.users`, sender display fields, bounded non-empty message text, JSONB attachment/poll, pinned and created timestamp fields. It defines group/channel/time and user indexes; member read/insert policies; revokes public/anon access; grants authenticated select/insert; and adds the table to `supabase_realtime`.

### Friends, Direct Chat and reactions

[`202611280002_study_friends_and_direct_chat.sql`](../supabase/migrations/202611280002_study_friends_and_direct_chat.sql#L1) defines:

- `study_friendships` (requester/addressee FKs, status check, self-pair check, active-pair uniqueness and participant indexes; updated-at trigger).
- `study_friend_privacy` (four privacy booleans and updated-at trigger).
- `study_user_blocks` (blocker/blocked composite key and self-block constraint).
- `study_direct_conversations` (two participant FKs, pair constraint/index and updated-at trigger).
- `study_direct_messages` (conversation/sender FKs, bounded non-empty text, attachment JSONB, reply FK, pinned/edited/deleted/reactions/created fields, conversation index).
- `study_group_message_reactions` and `study_direct_message_reactions` with message/user foreign keys, bounded emoji, composite primary keys and scoped RLS.

The migration defines policies, grants and RPCs for search, friend requests, remove/block/unblock, privacy, dashboard, direct conversation, group/direct message update and reactions. The SQL files `202611280003_chat_security_hardening.sql` and `202611280004_chat_security_review_remediation.sql` further change policies/functions, add `study_chat_reports`, and enforce entitlement, friendship, block and participant checks. Their Production deployment status is not inferred here.

### Integration findings

- Client service functions are connected to friend and direct-chat RPCs; direct-message reads/writes use the `study_direct_messages` table/RPCs.
- Group message sends use `send_study_group_message`; GroupScreen registers Realtime listeners for message INSERT/UPDATE/DELETE.
- DirectChatView registers message INSERT/UPDATE/DELETE Realtime listeners. The SQL migration adds the group message table and reaction tables to Realtime publication; the code inspection alone does not establish publication state in Production.
- Chat attachments store JSON metadata only in the inspected chat schema. No chat attachment upload/download integration or chat-specific Storage bucket/policies was found.
- Group poll votes, goals, manual check-ins, Learn Together state and Groups-local notifications do not have equivalent persistence calls in the inspected screen/service paths.
- `study_chat_reports` and `report_study_chat` exist in the security migration. Direct Chat invokes the RPC; Group message report does not.

### Production and authorization limits

No SQL was executed. No Production schema, migration history, RLS policy, grant, trigger, index or publication was queried during this feature-parity audit. Existing project notes record user-confirmed deployment of `202611280002` but Production catalog access returned HTTP 403; `202611280003` and `202611280004` deployment status remains unverified. Therefore this report does not claim that any expected object is present or missing in Production.

Static SQL contains restrictive RLS and `SECURITY DEFINER` RPC definitions. The hardening/remediation migrations include server-side chat entitlement and relationship checks; these are code-level observations, not live security validation. No exploitable vulnerability is asserted from this static audit. A live review must confirm the migrations and effective grants/policies before making deployment/security claims.

## 12. Test Coverage

### Existing automated coverage found

- Friends and requests: `test/studyFriendsCommunity.test.tsx`.
- Direct Chat: `test/directChatView.test.tsx`.
- Group chat UI/actions: `test/groupChatFullscreenRedesign.test.tsx`, `test/groupChatAndFocusDecoupling.test.tsx`.
- Group messages/Realtime, invites and activity sync: `test/groupRealtimeSubscription.test.tsx`, `test/groupInvitesAndSync.test.tsx`, `test/groupActivitySync.test.tsx`, `test/groupRooms.join.test.tsx`.
- Security/RPC contracts: `test/chatSecurityHardening.test.tsx`, `test/chatSecurityRemediation.test.tsx`.
- Notification subsystem: `test/notificationCentre.test.tsx`, `test/notifications.test.tsx`, `test/notificationLifecycle.test.tsx`.
- Maestro smoke/navigation: `.maestro/11_groups.yaml`, `.maestro/03_dashboard_navigation.yaml`. These cover Groups navigation/network-state screenshots, not the full Friends/Direct Chat workflows.
- No matching original Gemini prototype tests were found.

### Execution record

**Tests executed for this audit: 0.** This was a read-only static audit; no tests were run. Existing project notes document earlier host runs: Friends/Direct Chat and Group regression tests passed 4 suites / 18 tests during the migration; a later Group/Chat/security regression run passed 5 suites / 21 tests during Premium promotion removal. These are historical results from prior tasks, not verification performed for this report. No live Supabase, RLS, Realtime, Android, web visual, or E2E run is claimed here.

## 13. Priority-wise Implementation Backlog

Priorities are recommended follow-up work, not changes made by this audit.

### P0 — Critical functionality/security

- **No confirmed P0 gap established by static inspection.** Production schema and effective authorization were not verified. Confirm `202611280003`/`202611280004` deployment, effective RLS/grants and Realtime configuration with an authorized read-only Production audit before claiming security verification.

### P1 — Core workflow gaps

- Connect group-message reply IDs end-to-end and expose a Direct Chat reply path, or explicitly remove unsupported reply affordances.
- Replace the Group message “reported” toast with the existing report RPC and pass the correct group/message context.
- Establish an authenticated attachment upload/read path and render it in both Group and Direct Chat, or hide unsupported Direct Chat attachment capability.
- Load actual group members and connect supported role/admin operations to authorized backend functions; do not present empty/static member actions as real membership.
- Persist poll votes and any published polls through an authorized backend contract.

### P2 — Important secondary capabilities

- Persist group goals/pledges, manual check-ins, Learn Together content and group resources if these remain intended features.
- Define which activity data powers group insights and member profiles, then wire those summaries to actual backend records.
- Make Group Chat search cover the intended history range and persist unread state if cross-session unread indicators are required.
- Connect community notifications/preferences to the existing central notification service and database contracts.

### P3 — UI polish/optional parity

- Align prototype/current grouping, profile depth, reaction choices and secondary navigation only where product requirements still call for them.
- Perform device/web visual verification for narrow layouts, long text, localization, accessibility and theme states; do not infer visual fidelity from source inspection.

## 14. Final Audit Checklist

- Source found and inspected: **YES** — `geminigroupsource`, 6,369 lines; feature and workflow evidence is cited above.
- Source features inventoried: **40 auditable capabilities** (defined as matrix rows).
- Fully implemented: **16 / 40 (40.0%)**.
- Partially implemented: **12 / 40 (30.0%)**.
- UI only: **4 / 40 (10.0%)**.
- Backend only: **0 / 40 (0.0%)**.
- Missing: **2 / 40 (5.0%)**.
- Different implementation: **6 / 40 (15.0%)**.
- Not verifiable: **0 / 40 (0.0%)**.
- Report created: **YES**.
- Application source/test/migration files modified: **NO**.
- SQL or Production modified: **NO**.
