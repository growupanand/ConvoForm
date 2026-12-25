# ConvoForm

ConvoForm turns static forms into conversational experiences: creators build forms, share links, and collect completed conversations from respondents.

## Language

**Draft**:
The live `Form` + `FormField` rows the editor autosaves. A draft is visible to the form’s organization only and never served to respondents.
_Avoid_: Unpublished form (that means the `isPublished` open/closed switch)

**Form version**:
An immutable, numbered snapshot (`v1`, `v2`, …) created by publishing the draft. Respondents are served the latest version; a conversation stays pinned to the version it started on.
_Avoid_: Revision, release

**Publish**:
The explicit action that freezes the current draft into the next form version. It is separate from the `isPublished` switch that opens or closes a form for responses.
_Avoid_: Save, deploy

**Owner preview**:
A conversation the form’s creator runs from the form editor preview. It is stored and processed like any other submission (email, insights, analytics), but is tagged so activation funnels can exclude or segment it from real respondent traffic.
_Avoid_: Test conversation, draft submission

**Response label**:
A scored classification attached to a completed conversation. Tone and sentiment use the same values as the old LLM insights; lead temperature is new. Labels below a confidence threshold are hidden rather than shown.
_Avoid_: Tag, score

**Repeatable group**:
A form field that repeats a fixed set of child fields (`text`, `phone`, `email`) once per entry, between an admin-set minimum and maximum. One group answer is stored as a JSON array of entry objects in the field’s single `fieldValue` string.
_Avoid_: Configurable list, subform, multiple answers

**Lead temperature**:
How ready a respondent is to talk to a counselor: `Hot` (ready to proceed), `Warm` (exploring) or `Cold` (low intent). It is a response label, not a lead score from the CRM.
_Avoid_: Lead score, priority

**Auto-tag**:
An owner-defined response tag, such as Country or Budget. Each tag has up to six choices and is enabled per form under Settings → General.
_Avoid_: Custom category, custom field, segment

**Default language**:
The language the owner wrote a form's content in. Stored content and answers stay in this language; changing it is blocked while any additional language is enabled.
_Avoid_: Source locale, primary language

**Language translation**:
Owner-editable per-string translations of a form's content for one additional language, stored on the `Form` row and published with the form version. Missing translations fall back to the default-language string; stale translations are served but flagged “Outdated”.
_Avoid_: Locale, localization file, runtime translation

**Stable option id**:
An optional id on a multiple-choice option that survives label edits and language switches. Answers are always stored as the default-language option value, keyed by this id when present.
_Avoid_: Option key, translated value

**Hidden field placeholder**:
A `{{name}}` or `{{name|fallback}}` token in the welcome or end screen text that is replaced by the link's value for that hidden field. Without a value it shows the fallback, or nothing.
_Avoid_: Variable, merge tag, pill

**Bulk share link**:
A form link generated from one row of an uploaded CSV, TSV or Excel file, with that row's columns mapped to the form's hidden fields. A bulk download keeps every uploaded column and adds a `form_link` column.
_Avoid_: Batch link, campaign link, tagged link
