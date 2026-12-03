# Frontend Context Report

Generated: 2026-12-01 14:25:10Z

## Frontend Repo Snapshot
- Workspace: /home/sarojx/Documents/airabookai/airabook
- Branch: knowledgeBase/1st-version
- HEAD: ba2a64f
- Backend repo: /home/sarojx/Documents/airabookai/Agent
Generated: 2026-11-26 06:27:11Z

## Frontend Repo Snapshot
- Workspace: /Users/adarshbhattarai/code/Airabook/Airabook
- Branch: main
- HEAD: ea52424
- Backend repo: /Users/adarshbhattarai/code/Airabook/Agent

## Read First
- /home/sarojx/Documents/airabookai/airabook/AGENTS.md
- /home/sarojx/Documents/airabookai/airabook/ARCHITECTURE.md
- /home/sarojx/Documents/airabookai/airabook/README.md
- /home/sarojx/Documents/airabookai/airabook/SELF_UPDATE_WORKFLOW.md
- /home/sarojx/Documents/airabookai/Agent/AGENTS.md

## Frontend Working Tree


```text
 M ARCHITECTURE.md
 M docs/ACCOUNT_FILES_API_CONTRACT.md
 M e2e/workspace-selection.spec.mjs
 M generated/frontend-context-report.md
 M scripts/run-airabook-qa.mjs
 M src/components/files/FileRowActions.jsx
 D src/components/knowledge/ConfirmKnowledgeRemoval.jsx
 M src/components/knowledge/KnowledgeCollectionDetail.jsx
 M src/components/knowledge/KnowledgeCollectionSwitcher.jsx
 M src/components/knowledge/KnowledgeDocumentDialog.jsx
 M src/components/knowledge/KnowledgeFilesPreview.jsx
 M src/components/knowledge/KnowledgeUploadDialog.jsx
 M src/context/WorkspaceContext.jsx
 D src/data/knowledgeBaseMock.js
 M src/pages/KnowledgeBase.jsx
 M src/pages/MyFiles.jsx
 M src/services/ApiService.js
 M src/services/accountFilesService.js
 M src/services/enterpriseQueries.js
 M src/services/knowledgeGroupsService.js
?? e2e/helpers/knowledge-files.mjs
?? e2e/knowledge-base-upload.spec.mjs
?? src/components/files/AccountFileDeleteDialog.jsx
?? src/components/files/AccountFileTableControls.jsx
?? src/components/files/FileReadSwitch.jsx
?? src/components/knowledge/KnowledgeCollectionDeletion.jsx
?? src/components/knowledge/knowledgeFileDisplay.js
?? src/hooks/useKnowledgeFileIndexing.js
?? src/hooks/useKnowledgeGroupDeletions.js
 M generated/frontend-context-report.md
 M scripts/run-airabook-qa.mjs
 M src/components/ChatPanel.jsx
 M src/lib/aiStream.js
 M src/pages/Dashboard.jsx
?? docs/WRITING_ASSISTANT_RESEARCH.md
?? e2e/dashboard-research.spec.mjs
?? e2e/writing-assistant-research.spec.mjs
?? src/components/chat/ResearchResult.jsx
?? src/lib/webResearch.js
```

## Backend Snapshot
- Branch: main
- HEAD: 44f5eb8


```text
 M pom.xml
```

## Recent Commits
- 2026-11-29 ba2a64f before file upload connection
- 2026-11-24 01e5b23 knowledge base 1st version collection api connected
- HEAD: b189e94


```text
Working tree clean.
```

## Recent Commits
- 2026-11-20 ea52424 Test Personal pages with workspace access pending
- 2026-11-20 931ea3c Pin Playwright CI to Ubuntu 24.04
- 2026-11-16 80a1127 Updates on files
- 2026-11-10 b221546 Upgrade Firebase Functions to Node 22
- 2026-11-10 b864b76 Fix dependency lockfile for clean installs
- 2026-11-10 e0aa5a5 Updates
- 2026-11-04 8345a7e Merge pull request #112 from adarshbhattarai/feature/enterprise-workspace-changes
- 2026-11-04 fce0164 redesign the enterprise-workspace and introduced tanstack(reqct-query)

## High-Signal Paths
- /home/sarojx/Documents/airabookai/airabook/src/App.jsx
- /home/sarojx/Documents/airabookai/airabook/src/config/serviceEndpoints.js
- /home/sarojx/Documents/airabookai/airabook/src/services/ApiService.js
- /home/sarojx/Documents/airabookai/airabook/functions/index.js
- /home/sarojx/Documents/airabookai/airabook/functions/airabookaiStream.js
- /home/sarojx/Documents/airabookai/Agent/agent/src/main/java/com/ethela/agent/service/UnifiedChatStreamService.java
- /home/sarojx/Documents/airabookai/Agent/agent/src/main/java/com/ethela/agent/service/planner/PlannerAgentGraphService.java
