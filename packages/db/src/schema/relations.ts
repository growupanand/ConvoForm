import { relations } from "drizzle-orm";

import { aiProviderCredential } from "./aiProviders/aiProviderCredential";
import { organizationAiSettings } from "./aiProviders/organizationAiSettings";
import { channelConnection } from "./channelConnections/channelConnection";
import { conversation } from "./conversations/conversation";
import { fileUpload } from "./fileUploads/fileUpload";
import { formDesign } from "./formDesigns/formDesigns";
import { formField } from "./formFields/formField";
import { formVersion } from "./formVersions/formVersion";
import { form } from "./forms/form";
import { formIntegration } from "./integrations/formIntegration";
import { integration } from "./integrations/integration";
import { organization } from "./organizations/organization";
import { formSpreadsheet } from "./spreadsheets/formSpreadsheet";
import { formSpreadsheetSync } from "./spreadsheets/formSpreadsheetSync";
import { webhookDelivery } from "./webhooks/webhookDelivery";
import { webhookEndpoint } from "./webhooks/webhookEndpoint";

export const formFieldRelations = relations(formField, ({ one }) => ({
  form: one(form, {
    fields: [formField.formId],
    references: [form.id],
  }),
}));

export const formRelations = relations(form, ({ many, one }) => ({
  formFields: many(formField),
  formDesigns: many(formDesign),
  formVersions: many(formVersion),
  conversations: many(conversation),
  formIntegrations: many(formIntegration),
  spreadsheet: one(formSpreadsheet),
  webhookEndpoints: many(webhookEndpoint),
  // Matched on the form's organization, so a respondent request can read the
  // owner's encrypted AI keys in the query that already loads the form.
  aiProviderCredentials: many(aiProviderCredential),
  organizationAiSettings: one(organizationAiSettings, {
    fields: [form.organizationId],
    references: [organizationAiSettings.organizationId],
  }),
}));

/** The other side of `form.aiProviderCredentials`, which Drizzle requires. */
export const aiProviderCredentialRelations = relations(
  aiProviderCredential,
  ({ one }) => ({
    form: one(form, {
      fields: [aiProviderCredential.organizationId],
      references: [form.organizationId],
    }),
  }),
);

export const formVersionRelations = relations(formVersion, ({ one }) => ({
  form: one(form, {
    fields: [formVersion.formId],
    references: [form.id],
  }),
}));

export const conversationRelations = relations(conversation, ({ one }) => ({
  form: one(form, {
    fields: [conversation.formId],
    references: [form.id],
  }),
  formVersion: one(formVersion, {
    fields: [conversation.formVersionId],
    references: [formVersion.id],
  }),
}));

export const integrationRelations = relations(integration, ({ many }) => ({
  formIntegrations: many(formIntegration),
}));

export const formIntegrationRelations = relations(
  formIntegration,
  ({ one }) => ({
    form: one(form, {
      fields: [formIntegration.formId],
      references: [form.id],
    }),
    integration: one(integration, {
      fields: [formIntegration.integrationId],
      references: [integration.id],
    }),
  }),
);

export const formSpreadsheetRelations = relations(
  formSpreadsheet,
  ({ one, many }) => ({
    form: one(form, {
      fields: [formSpreadsheet.formId],
      references: [form.id],
    }),
    integration: one(integration, {
      fields: [formSpreadsheet.integrationId],
      references: [integration.id],
    }),
    syncs: many(formSpreadsheetSync),
  }),
);

export const formSpreadsheetSyncRelations = relations(
  formSpreadsheetSync,
  ({ one }) => ({
    spreadsheet: one(formSpreadsheet, {
      fields: [formSpreadsheetSync.formSpreadsheetId],
      references: [formSpreadsheet.id],
    }),
    conversation: one(conversation, {
      fields: [formSpreadsheetSync.conversationId],
      references: [conversation.id],
    }),
  }),
);

export const channelConnectionRelations = relations(
  channelConnection,
  ({ one }) => ({
    form: one(form, {
      fields: [channelConnection.formId],
      references: [form.id],
    }),
  }),
);

export const fileUploadRelations = relations(fileUpload, ({ one }) => ({
  organization: one(organization, {
    fields: [fileUpload.organizationId],
    references: [organization.id],
  }),
  form: one(form, {
    fields: [fileUpload.formId],
    references: [form.id],
  }),
  conversation: one(conversation, {
    fields: [fileUpload.conversationId],
    references: [conversation.id],
  }),
}));

export const formDesignsRelations = relations(formDesign, ({ one }) => ({
  form: one(form, {
    fields: [formDesign.formId],
    references: [form.id],
  }),
}));

export const webhookEndpointRelations = relations(
  webhookEndpoint,
  ({ one, many }) => ({
    form: one(form, {
      fields: [webhookEndpoint.formId],
      references: [form.id],
    }),
    deliveries: many(webhookDelivery),
  }),
);

export const webhookDeliveryRelations = relations(
  webhookDelivery,
  ({ one }) => ({
    endpoint: one(webhookEndpoint, {
      fields: [webhookDelivery.endpointId],
      references: [webhookEndpoint.id],
    }),
  }),
);
