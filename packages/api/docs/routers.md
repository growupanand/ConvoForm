# API Routers Documentation

This document provides a comprehensive overview of the tRPC routers available in the `@convoform/api` package.

## Router Overview

The API is structured into several routers, combined in the root `appRouter`.

| Router Name | Description |
| :--- | :--- |
| `formRouter` | Manage forms (create, read, update, delete) |
| `conversationRouter` | Manage form submissions/conversations and statistics |
| `formFieldRouter` | Manage individual fields within a form |
| `formDesignRouter` | Manage form visual design and styling |
| `fileUploadRouter` | Handle file uploads, downloads, and storage management |
| `aiFormGenerationRouter` | AI capabilities for generating forms and questions |
| `metricsRouter` | Dashboard metrics and analytics |
| `organizationRouter` | Organization-level data |
| `usageRouter` | Usage tracking and limits |
| `googleRouter` | Google Drive/Forms integration |

Auth webhooks are not exposed. Users, organizations and memberships are
written directly by better-auth through the Drizzle adapter, so there is no
mirroring webhook to keep in sync.

Organization roles are defined once, in `src/lib/permissions.ts`: owners and
admins can change everything (only owners can rename the organization), members
can view everything and export responses. Every mutation on organization data
uses `orgPermissionProcedure`; `tests/permissions.test.ts` fails when a new one
does not.

Form content uses publish-based versioning: the editor writes to the live
`Form` + `FormField` draft, publishing freezes it into an immutable
`FormVersion` snapshot, and public reads serve the latest published version.

---

## `formRouter`

Handles the core Form entity operations.

### Procedures

- **`create`** (`mutation`, `orgPermissionProcedure({ form: ["create"] })`)
    - **Input**: `CreateFormInput` (name, overview, etc.)
    - **Output**: Created form object with default fields and design.
- **`getAll`** (`query`, `orgProtectedProcedure`)
    - **Input**: `{ organizationId: string }`
    - **Output**: Array of forms for the organization.
- **`getOne`** (`query`, `orgProtectedProcedure`)
    - **Input**: `{ id: string }`
    - **Output**: Draft form row from the caller's organization.
- **`getPublicStatus`** (`query`, `publicProcedure`)
    - **Input**: `{ id: string }`
    - **Output**: `{ id, isPublished }`, used by the respondent page without exposing draft content.
- **`getOneWithFields`** (`query`, `publicProcedure`)
    - **Input**: `{ id: string }`
    - **Output**: Latest **published** form version with `formFields` (falls back to live rows only for an open form with no version).
- **`getDraftWithFields`** (`query`, `orgProtectedProcedure`)
    - **Input**: `{ id: string }`
    - **Output**: Owner-only draft form with `formFields`, used by the editor and preview.
- **`getPublishState`** (`query`, `orgProtectedProcedure`)
    - **Input**: `{ formId: string }`
    - **Output**: `{ hasUnpublishedChanges, latestVersion }` from the draft snapshot hash.
- **`getVersions`** (`query`, `orgProtectedProcedure`)
    - **Input**: `{ formId: string }`
    - **Output**: Read-only version history (number, publishedAt, publisher).
- **`publish`** (`mutation`, `orgPermissionProcedure({ form: ["publish"] })`)
    - **Input**: `{ formId: string }`
    - **Output**: The newly created immutable version.
- **`patch`** (`mutation`, `orgPermissionProcedure({ form: ["update"] })`)
    - **Input**: `patchFormSchema` (partial update)
    - **Output**: Updated form.
- **`updateForm`** (`mutation`, `orgPermissionProcedure({ form: ["update"] })`)
    - **Input**: `updateFormInputSchema` (full update excluding fields)
    - **Output**: Updated form.
- **`delete`** (`mutation`, `orgPermissionProcedure({ form: ["delete"] })`)
    - **Input**: `{ id: string }`
    - **Output**: Deleted form object.
- **`updateShowOrganizationName`** (`mutation`, `orgPermissionProcedure({ form: ["update"] })`)
    - **Input**: `{ formId: string, showOrganizationName: boolean, organizationName?: string }`
- **`updateShowOrganizationLogo`** (`mutation`, `orgPermissionProcedure({ form: ["update"] })`)
    - **Input**: `{ formId: string, showOrganizationLogo: boolean, organizationLogoUrl?: string }`
- **`updateShowCustomEndScreenMessage`** (`mutation`, `orgPermissionProcedure({ form: ["update"] })`)
    - **Input**: `{ formId: string, showCustomEndScreenMessage: boolean, customEndScreenMessage?: string }`
- **`updateIsPublished`** (`mutation`, `orgPermissionProcedure({ form: ["publish"] })`)
    - **Input**: `{ formId: string, isPublished: boolean }`

---

## `conversationRouter`

Manages form submissions (conversations) between respondents and the form.

### Procedures

- **`getAll`** (`query`, `authProtectedProcedure`)
    - **Input**: `{ formId: string }`
    - **Output**: List of conversations for a form.
- **`getOne`** (`query`, `publicProcedure`)
    - **Input**: `{ id: string }`
    - **Output**: Single conversation details.
- **`create`** (`mutation`, `publicProcedure`)
    - **Input**: `insertConversationSchema`
    - **Output**: Created conversation.
- **`stats`** (`query`, `orgProtectedProcedure`)
    - **Input**: `{ formId?: string }`
    - **Output**: Statistics object (totalCount, finishedTotalCount, partialTotalCount, liveTotalCount).
- **`formAnalytics`** (`query`, `orgProtectedProcedure`)
    - **Input**: `{ formId: string }`
    - **Output**: `FormAnalytics`: totals, median finish time, and per question the answered, left-here and follow-up counts, a summary for its field type and the latest answers. With fewer than 30 respondents it holds every answer and the progress of each person (`people`, otherwise `null`). People still filling in the form are only counted in `liveCount`; owner previews are left out.
- **`questionAnswers`** (`query`, `orgProtectedProcedure`)
    - **Input**: `{ formId: string, questionId: string }`
    - **Output**: `QuestionAnswer[]`: every answer to one question, newest first. For a multiple choice question, only the answers people typed themselves.
- **`updateFormFieldResponses`** (`mutation`, `publicProcedure`)
    - **Input**: `{ id: string, formFieldResponses: ... }`
- **`updateTranscript`** (`mutation`, `publicProcedure`)
    - **Input**: `{ id: string, transcript: ... }`
- **`generateInsights`** (`mutation`, `publicProcedure`)
    - **Input**: `{ conversationId: string }`
    - **Output**: AI-generated insights for the conversation.

---

## `formFieldRouter`

Manage individual fields (questions) within a form.

### Procedures

- **`createFormField`** (`mutation`, `orgPermissionProcedure({ form: ["update"] })`)
    - **Input**: `insertFormFieldSchema`
    - **Output**: void (creates field and updates order).
- **`patchFormField`** (`mutation`, `orgPermissionProcedure({ form: ["update"] })`)
    - **Input**: `patchFormFieldSchema`
- **`updateFormField`** (`mutation`, `orgPermissionProcedure({ form: ["update"] })`)
    - **Input**: `updateFormFieldSchema`
- **`deleteFormField`** (`mutation`, `orgPermissionProcedure({ form: ["update"] })`)
    - **Input**: `{ id: string }`

---

## `aiFormGenerationRouter`

AI-powered features for generating forms.

### Procedures

- **`generateFields`** (`mutation`, `publicProcedure`)
    - **Input**: `{ formContext: string, maxFields?: number, templateType?: string }`
    - **Output**: Array of suggested form fields.
- **`generateMetadata`** (`mutation`, `orgPermissionProcedure({ form: ["create"] })`)
    - **Input**: `{ formContext: string, selectedFields: ... }`
    - **Output**: Generated form title, description, and messages.
- **`createFormFromFields`** (`mutation`, `orgPermissionProcedure({ form: ["create"] })`)
    - **Input**: `{ formName, formDescription, selectedFields, organizationId, ... }`
    - **Output**: Result object with created form details.
- **`getTemplates`** (`query`, `publicProcedure`)
    - **Output**: List of available form templates.

---

## `fileUploadRouter`

Handles file storage operations.

### Procedures

- **`uploadFile`** (`mutation`, `publicProcedure`)
    - **Input**: `{ fileName, fileType, fileSize, fileBuffer, conversationId }`
    - **Output**: `{ fileId, storedPath, ... }`
- **`getDownloadUrl`** (`mutation`, `orgProtectedProcedure`)
    - **Input**: `{ fileId: string }`
    - **Output**: Signed download URL.
- **`deleteFile`** (`mutation`, `orgPermissionProcedure({ response: ["delete"] })`)
    - **Input**: `{ fileId: string }`
- **`getOrganizationStats`** (`query`, `orgProtectedProcedure`)
    - **Output**: Storage and bandwidth usage statistics.

---

## `metricsRouter`

Dashboard metrics.

### Procedures

- **`getFormMetrics`** (`query`, `orgProtectedProcedure`)
    - **Input**: `{ organizationId: string }`
    - **Output**: Form creation trends and totals.

---

## `formDesignRouter`

### Procedures

- **`create`**, **`getAll`**, **`getOne`**, **`delete`**, **`patch`**
- Manages `FormDesign` entities (theme, colors) for different screen types.

---

## `usageRouter`

### Procedures

- **`getUsgae`** (`query`, `orgProtectedProcedure`)
    - **Output**: Array of usage stats (Responses count, Storage used) compared to plan limits.

---

## `googleRouter`

Integration with Google Drive/Forms.

### Procedures

- **`getGoogleForms`**: List Google Forms in user's Drive.
- **`getGoogleForm`**: Get details of a specific Google Form for import.
