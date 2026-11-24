# Frontend Context Report

Generated: 2026-11-24 14:42:58Z

## Frontend Repo Snapshot
- Workspace: /home/sarojx/Documents/airabookai/airabook
- Branch: knowledgeBase/1st-version
- HEAD: 80a1127
- Backend repo: /home/sarojx/Documents/airabookai/Agent

## Read First
- /home/sarojx/Documents/airabookai/airabook/AGENTS.md
- /home/sarojx/Documents/airabookai/airabook/ARCHITECTURE.md
- /home/sarojx/Documents/airabookai/airabook/README.md
- /home/sarojx/Documents/airabookai/airabook/SELF_UPDATE_WORKFLOW.md
- /home/sarojx/Documents/airabookai/Agent/AGENTS.md

## Frontend Working Tree


```text
 M ARCHITECTURE.md
 M e2e/workspace-selection.spec.mjs
 M generated/frontend-context-report.md
 M scripts/workspaceSelection.test.mjs
 M src/App.jsx
 M src/components/navigation/Sidebar.jsx
 M src/config/serviceEndpoints.js
 M src/services/workspaceSelection.js
?? src/components/knowledge/ConfirmKnowledgeRemoval.jsx
?? src/components/knowledge/CreateCollectionDialog.jsx
?? src/components/knowledge/KnowledgeCollectionDetail.jsx
?? src/components/knowledge/KnowledgeDocumentDialog.jsx
?? src/components/knowledge/KnowledgeFilesPreview.jsx
?? src/components/knowledge/KnowledgeUploadDialog.jsx
?? src/data/knowledgeBaseMock.js
?? src/pages/KnowledgeBase.jsx
?? src/services/knowledgeGroupsService.js
```

## Backend Snapshot
- Branch: main
- HEAD: 7fbee8e


```text
 M pom.xml
```

## Recent Commits
- 2026-11-16 80a1127 Updates on files
- 2026-11-10 b221546 Upgrade Firebase Functions to Node 22
- 2026-11-10 b864b76 Fix dependency lockfile for clean installs
- 2026-11-10 e0aa5a5 Updates
- 2026-11-04 8345a7e Merge pull request #112 from adarshbhattarai/feature/enterprise-workspace-changes
- 2026-11-04 fce0164 redesign the enterprise-workspace and introduced tanstack(reqct-query)
- 2026-10-29 819f04b Merge pull request #111 from adarshbhattarai/feature/api-key-ui
- 2026-10-27 7635dc1 Fix API key dialog smoke test expectations

## High-Signal Paths
- /home/sarojx/Documents/airabookai/airabook/src/App.jsx
- /home/sarojx/Documents/airabookai/airabook/src/config/serviceEndpoints.js
- /home/sarojx/Documents/airabookai/airabook/src/services/ApiService.js
- /home/sarojx/Documents/airabookai/airabook/functions/index.js
- /home/sarojx/Documents/airabookai/airabook/functions/airabookaiStream.js
- /home/sarojx/Documents/airabookai/Agent/agent/src/main/java/com/ethela/agent/service/UnifiedChatStreamService.java
- /home/sarojx/Documents/airabookai/Agent/agent/src/main/java/com/ethela/agent/service/planner/PlannerAgentGraphService.java
