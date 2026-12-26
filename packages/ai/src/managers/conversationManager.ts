import type { CoreConversation } from "@convoform/db/src/schema";
import {
  type LanguageCode,
  languageCodeSchema,
} from "@convoform/db/src/schema";
import { type ILogger, createConversationLogger } from "@convoform/logger";
import type { EdgeTracer } from "@convoform/tracing";

/**
 * Manages a conversation object and provides methods to update it in the database.
 * @class ConversationManager
 */
export class ConversationManager {
  /**
   * The conversation object managed by this class.
   * @type {CoreConversation}
   * @private
   */
  private conversation: CoreConversation;

  /**
   * The callback function to call when the conversation is updated.
   * @type {((conversation: CoreConversation) => Promise<void>) | undefined}
   * @private
   */
  private onUpdateConversation?: (
    conversation: CoreConversation,
  ) => Promise<void>;

  /**
   * Logger instance with conversation context
   * @type {ILogger}
   * @private
   */
  private logger: ILogger;

  private tracer?: EdgeTracer;

  /**
   * Initializes the ConversationManager.
   * @constructor
   * @param {Object} opts - The options to initialize the ConversationManager.
   * @param {CoreConversation} opts.conversation - The conversation object to manage.
   * @param {(conversation: CoreConversation) => Promise<void>} [opts.onUpdateConversation] - The callback function to call when the conversation is updated.
   */
  constructor(opts: {
    conversation: CoreConversation;
    onUpdateConversation?: ConversationManager["onUpdateConversation"];
    tracer?: EdgeTracer;
  }) {
    this.conversation = opts.conversation;
    this.onUpdateConversation = opts.onUpdateConversation;
    this.tracer = opts.tracer;

    // Create logger with conversation context
    this.logger = createConversationLogger({
      conversationId: opts.conversation.id,
      formId: opts.conversation.form.id,
      organizationId: opts.conversation.organizationId,
    });

    this.logger.debug("ConversationManager initialized", {
      fieldCount: opts.conversation.formFieldResponses.length,
      isInProgress: opts.conversation.isInProgress,
    });
  }

  /**
   * Gets the conversation object managed by this class.
   * @returns {CoreConversation} The conversation object.
   */
  public getConversation() {
    return this.conversation;
  }

  /**
   * Updates the conversation object in the database.
   * @returns {Promise<void>} A promise that resolves when the conversation is updated.
   */
  public async updateConversation() {
    let success = false;
    if (this.onUpdateConversation) {
      const timer = this.logger.startTimer("manager.updateConversation");

      // We want to make sure that update failed should not prevent the flow to continue
      try {
        await this.onUpdateConversation(this.conversation);
        success = true;

        timer.end({ success: true });
      } catch (error) {
        timer.end({
          success: false,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return success;
  }

  /**
   * Updates the current field ID in the conversation object and updates it in the database.
   * @param {string} fieldId - The ID of the current field.
   * @returns {Promise<void>} A promise that resolves when the conversation is updated.
   */
  public async updateCurrentFieldId(fieldId: string) {
    this.logger.info("Updating current field", {
      fieldId,
      previousFieldId: this.conversation.currentFieldId,
    });

    this.conversation.currentFieldId = fieldId;
    await this.updateConversation();
  }

  /**
   * Saves the answer of a field in the conversation object and updates it in the database.
   * @param {string} fieldId - The ID of the field.
   * @param {string} fieldValue - The answer of the field.
   * @returns {Promise<void>} A promise that resolves when the conversation is updated.
   */
  public async saveFieldAnswer(fieldId: string, fieldValue: string) {
    const field = this.conversation.formFieldResponses.find(
      (field) => field.id === fieldId,
    );

    if (!field) {
      this.logger.error("Field not found", { fieldId });
      throw new Error("Field not found");
    }

    this.logger.info("Saving field answer", {
      fieldId,
      fieldName: field.fieldName,
      fieldType: field.fieldConfiguration.inputType,
      answerLength: fieldValue.length,
    });

    field.fieldValue = fieldValue;
    await this.updateConversation();
  }

  /**
   * Adds a user message to the conversation object and updates it in the database.
   * @param {string} message - The user message.
   * @returns {Promise<void>} A promise that resolves when the conversation is updated.
   */
  public async addUserMessage(message: string) {
    this.logger.debug("Adding user message", {
      messageLength: message.length,
      transcriptLength: this.conversation.transcript.length + 1,
    });

    this.conversation.transcript.push({
      role: "user",
      content: message,
      ...this.getTranscriptLanguageFields(),
    });
    await this.updateConversation();
  }

  /**
   * Adds an AI message to the conversation object and updates it in the database.
   * @param {string} message - The AI message.
   * @returns {Promise<void>} A promise that resolves when the conversation is updated.
   */
  public async addAIMessage(message: string) {
    this.logger.debug("Adding AI message", {
      messageLength: message.length,
      transcriptLength: this.conversation.transcript.length + 1,
    });

    this.conversation.transcript.push({
      role: "assistant",
      content: message,
      ...this.getTranscriptLanguageFields(),
    });
    await this.updateConversation();
  }

  /**
   * Gets the current respondent language. Old conversations have no value;
   * they behave as if they used the form's default language.
   */
  public getLanguage(): LanguageCode | undefined {
    const language = this.conversation.metaData?.language;
    const parsed = languageCodeSchema.safeParse(language);
    return parsed.success ? parsed.data : undefined;
  }

  /**
   * Updates the respondent language and persists it on the conversation.
   */
  public async setLanguage(language: LanguageCode) {
    this.logger.info("Updating conversation language", {
      previousLanguage: this.conversation.metaData?.language,
      language,
    });

    this.conversation.metaData = {
      ...(this.conversation.metaData ?? {}),
      language,
    };
    await this.updateConversation();
  }

  /**
   * Replaces the pending assistant question in place when it is the last
   * transcript entry. If the last entry is a user message (a previous stream
   * failed before it was persisted), appends the new question instead.
   */
  public async replaceLastAIMessage(message: string, language?: LanguageCode) {
    const transcript = this.conversation.transcript;
    const lastMessage = transcript[transcript.length - 1];

    if (lastMessage?.role === "assistant") {
      lastMessage.content = message;
      if (language) {
        lastMessage.language = language;
      }
      this.logger.debug("Replaced pending AI message", {
        messageLength: message.length,
        language,
      });
    } else {
      transcript.push({
        role: "assistant",
        content: message,
        ...(language ? { language } : {}),
      });
      this.logger.debug("Appended re-asked AI message", {
        messageLength: message.length,
        language,
      });
    }

    await this.updateConversation();
  }

  private getTranscriptLanguageFields() {
    const language = this.getLanguage();
    return language ? { language } : {};
  }

  /**
   * Marks the most recent user message as insufficient, so the conversation
   * service can cap repeated follow-ups for the same field.
   * @returns {Promise<void>} A promise that resolves when the conversation is updated.
   */
  public async markLastUserMessageInsufficient() {
    const lastUserMessage = [...this.conversation.transcript]
      .reverse()
      .find((message) => message.role === "user");

    if (!lastUserMessage) {
      this.logger.warn("No user message to mark as insufficient");
      return;
    }

    lastUserMessage.answerCheck = "insufficient";
    await this.updateConversation();
  }

  /**
   * Marks the most recent user message as not accepted. It does not trigger an
   * update: the follow-up question added next persists the same transcript.
   */
  public markLastUserMessageNeedsFollowUp() {
    const lastUserMessage = this.conversation.transcript.findLast(
      (message) => message.role === "user",
    );

    if (lastUserMessage) {
      lastUserMessage.needsFollowUp = true;
    }
  }

  /**
   * Gets the next empty field in the conversation object.
   * @returns {CoreConversation["formFieldResponses"][number] | undefined} The next empty field or undefined if there is no empty field.
   */
  public getNextEmptyField() {
    return this.conversation.formFieldResponses.find(
      (field) => !field.fieldValue,
    );
  }

  /**
   * Checks if the conversation is complete.
   * @returns {boolean} True if the conversation is complete, false otherwise.
   */
  public checkConversationIsComplete() {
    return this.conversation.finishedAt !== null;
  }

  /**
   * Marks the conversation as complete and updates it in the database.
   * @returns {Promise<void>} A promise that resolves when the conversation is updated.
   */
  public async markConversationComplete() {
    this.logger.info("Marking conversation as complete", {
      totalFields: this.conversation.formFieldResponses.length,
      filledFields: this.conversation.formFieldResponses.filter(
        (f) => f.fieldValue,
      ).length,
      transcriptLength: this.conversation.transcript.length,
    });

    this.conversation.isInProgress = false;
    this.conversation.finishedAt = new Date();
    await this.updateConversation();
  }

  /**
   * Gets a field by its ID.
   * @param {string} fieldId - The ID of the field.
   * @returns {CoreConversation["formFieldResponses"][number] | undefined} The field or undefined if the field is not found.
   */
  public getFieldById(fieldId: string) {
    return this.conversation.formFieldResponses.find(
      (field) => field.id === fieldId,
    );
  }

  /**
   * Updates the name of the conversation object and updates it in the database.
   * @param {string} name - The new name of the conversation.
   * @returns {Promise<void>} A promise that resolves when the conversation is updated.
   */
  public async updateConversationName(name: string) {
    this.logger.info("Updating conversation name", {
      newName: name,
      previousName: this.conversation.name,
    });

    this.conversation.name = name;
    await this.updateConversation();
  }
}
