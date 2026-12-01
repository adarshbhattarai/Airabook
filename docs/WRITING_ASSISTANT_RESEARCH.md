# Online research in Aira chat

The writing assistant and dashboard both offer **Research online** in their chat composers.
On the dashboard, the button highlights in place. **Send** searches using the text in the same
composer while research is selected. Suggestions, book context, attachments, and **Surprise me**
remain available. In the writing assistant, the button opens an editable **Public search query**
with its own **Search web** action.

Research uses Firebase authentication and the Spring chat stream. The request carries only the
text of the public query and the conversation ID when one exists. Selected book, editor context,
and draft attachments stay with ordinary chat.

The result appears in the current conversation with a timestamp, the grounded answer, and an
expandable **Sources** list.
Each source links to the page and can show the answer passages it supports. Google Search
Suggestions open the corresponding Google searches. A successful search returns to ordinary
chat. An unavailable or ungrounded result keeps the query editable for retry.

Both surfaces use the Spring `ASSISTANT` research request contract. Ordinary dashboard messages
continue using `DASHBOARD`. Research turns live in the open conversation and are transient.
Dashboard conversation history continues to use Spring's persisted ordinary chat.

The button is available with Vite's isolated local-emulator profile. Set `VITE_RESEARCH_ENABLED=true`
before starting or building other frontend profiles. Spring also needs
`AIRABOOK_RESEARCH_ENABLED=true` and Vertex AI credentials.

`e2e/writing-assistant-research.spec.mjs` tests sign-in against Firebase emulators, the authenticated
stream request, sources, and error handling with a fixture response.
`e2e/dashboard-research.spec.mjs` exercises the dashboard toggle, shared input, creation controls,
source links, retry, and returning to ordinary chat with the same conversation ID.
The writing assistant's opt-in live test requires
`PLAYWRIGHT_RESEARCH_LIVE=true` and a frontend targeting Spring's local Firebase emulator profile
with a valid Vertex AI project. The live test makes one public Gemini research request.
