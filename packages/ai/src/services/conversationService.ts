import {
  type NumberFieldMessagesShape,
  type ViewerTranslator,
  createNumberFieldMessages,
  createPhotoFieldMessages,
  createRepeatableGroupMessages,
  createTranslator,
  createVideoFieldMessages,
} from "@convoform/common";
import type {
  CoreConversation,
  FormFieldResponses,
  LanguageCode,
} from "@convoform/db/src/schema";
import { languageCodeSchema } from "@convoform/db/src/schema";
import { validateNumberAnswer } from "@convoform/db/src/schema/formFields/number";
import {
  type RepeatableGroupMessages,
  formatRepeatableGroupEntriesForTranscript,
  formatRepeatableGroupQuestion,
  formatRepeatableGroupReprompt,
  parseRepeatableGroupAnswer,
} from "@convoform/db/src/schema/formFields/repeatableGroup";
import { shouldSkipValidation } from "@convoform/db/src/schema/formFields/utils";
import { inputTypeEnum } from "@convoform/db/src/schema/formFields/validation";
import { personalizeFormText } from "@convoform/db/src/schema/forms/hiddenFieldPlaceholders";
import {
  normalizeMultipleChoiceAnswer,
  resolveFieldText,
  resolveFormText,
} from "@convoform/db/src/schema/forms/translations";
import { type ILogger, createConversationLogger } from "@convoform/logger";
import type { EdgeTracer } from "@convoform/tracing";
import {
  type AsyncIterableStream,
  type InferUIMessageChunk,
  type UIMessage,
  createUIMessageStream,
} from "ai";
import { extractFieldAnswer } from "../ai-actions/extractFieldAnswer";
import { generateConversationName } from "../ai-actions/generateConversationName";
import { streamFieldQuestion } from "../ai-actions/streamFieldQuestion";
import {
  type AnswerSufficiencyResult,
  DEFAULT_ANSWER_CHECK_PROVIDER,
  checkAnswerSufficiency,
} from "../decision";
import type { ConversationManager } from "../managers/conversationManager";
import { extractFieldInputType } from "../utils";
import type { ConversationAIMetadata } from "../utils/llmAnalyticsUtils";
import {
  type PhotoFieldMessages,
  formatPhotoChannelQuestion,
  formatPhotoReprompt,
} from "../utils/photoField";
import { validateSaveExactRatingAnswer } from "../utils/validateRatingAnswer";
import {
  type VideoFieldMessages,
  formatVideoChannelQuestion,
  formatVideoReprompt,
} from "../utils/videoField";

export type ConversationServiceUIMessage = UIMessage<
  never, // metadata type
  {
    conversation?: CoreConversation;
  }
>;

/** Stop asking the decision model after this many follow-ups per field. */
export const MAX_INSUFFICIENT_FOLLOWUPS = 2;

/**
 * ============================================
 * ----------- CONVERSATION SERVICE -----------
 * ============================================
 *
 * Handles the core conversation orchestration logic.
 *
 * orchestrateConversation() handles below flows when user submits answer:
 *
 * 0. Answer sufficiency check (unless the form opts out):
 *    - If the reply is not good enough, skip extraction and stream a follow-up
 *    - On timeout/error, continue with the normal flow below
 *
 * 1. Invalid answer:
 *    - Generate and stream followup question
 *
 * 2. Valid answer and next field exists:
 *    - Save answer
 *    - Generate and stream question for next field
 *
 * 3. Valid answer and no next field:
 *    - Save answer
 *    - Mark conversation as complete
 *    - Add the end message to the transcript
 *    - Stream it only for channel clients; web clients switch to the end screen
 */

export type ConversationServiceDeps = {
  checkAnswerSufficiency?: typeof checkAnswerSufficiency;
  /**
   * Verifies that a submitted video file belongs to this conversation and
   * organization, is not deleted, and is actually a video. Injected so the
   * engine stays independent of the database layer.
   */
  validateVideoAnswer?: VideoAnswerValidator;
  /**
   * Verifies that a submitted photo file belongs to this conversation and
   * organization, is not deleted, and is actually a photo. Injected so the
   * engine stays independent of the database layer.
   */
  validatePhotoAnswer?: PhotoAnswerValidator;
  /**
   * Web clients render the end screen from the conversation snapshot, so the
   * synthetic end message must not be streamed into the question UI. Channel
   * clients still need the message as plain text.
   *
   * Defaults to true to preserve the channel/plain-text behaviour.
   */
  includeEndMessageInStream?: boolean;
};

export type VideoAnswerValidationInput = {
  conversationId: string;
  organizationId: string;
  fieldId: string;
  fileId: string;
};

export type VideoAnswerValidationResult = {
  valid: boolean;
  error?: string;
};

export type VideoAnswerValidator = (
  input: VideoAnswerValidationInput,
) => Promise<VideoAnswerValidationResult>;

export type PhotoAnswerValidationInput = VideoAnswerValidationInput;
export type PhotoAnswerValidationResult = VideoAnswerValidationResult;
export type PhotoAnswerValidator = (
  input: PhotoAnswerValidationInput,
) => Promise<PhotoAnswerValidationResult>;

export class ConversationService {
  private conversationManager: ConversationManager;
  private streamId: string;
  private endMessage = "Form completed successfully!";
  private logger: ILogger;
  private tracer?: EdgeTracer;
  private checkAnswerSufficiency: typeof checkAnswerSufficiency;
  private includeEndMessageInStream: boolean;
  private validateVideoAnswer: VideoAnswerValidator;
  private validatePhotoAnswer: PhotoAnswerValidator;
  private defaultLanguage: LanguageCode;
  private translator: ViewerTranslator;

  constructor(
    conversationManager: ConversationManager,
    streamId: string,
    tracer?: EdgeTracer,
    deps: ConversationServiceDeps = {},
  ) {
    this.conversationManager = conversationManager;
    this.streamId = streamId;
    this.tracer = tracer;
    this.checkAnswerSufficiency =
      deps.checkAnswerSufficiency ?? checkAnswerSufficiency;
    this.includeEndMessageInStream = deps.includeEndMessageInStream ?? true;
    this.validateVideoAnswer =
      deps.validateVideoAnswer ??
      (async () => ({
        valid: false,
        error: "Video answers are not available right now.",
      }));
    this.validatePhotoAnswer =
      deps.validatePhotoAnswer ??
      (async () => ({
        valid: false,
        error: "Photo answers are not available right now.",
      }));

    const conversation = conversationManager.getConversation();

    // Create logger with conversation context
    this.logger = createConversationLogger({
      conversationId: conversation.id,
      formId: conversation.form.id,
      organizationId: conversation.organizationId,
    });

    this.defaultLanguage = languageCodeSchema.safeParse(
      conversation.form.defaultLanguage,
    ).success
      ? (conversation.form.defaultLanguage as LanguageCode)
      : "en";
    this.translator = createTranslator(this.getLanguage());

    this.endMessage = this.resolveEndMessage();
  }

  /**
   * Get analytics metadata from current conversation
   */
  private getAnalyticsMetadata(): ConversationAIMetadata {
    const conversation = this.conversationManager.getConversation();
    return {
      formId: conversation.form.id,
      conversationId: conversation.id,
      organizationId: conversation.organizationId,
      // Conversations are anonymous (no userId), only organization-level tracking
      userId: undefined,
    };
  }

  private getLanguage(): LanguageCode {
    const parsed = languageCodeSchema.safeParse(
      this.conversationManager.getConversation().metaData?.language,
    );
    return parsed.success ? parsed.data : this.defaultLanguage;
  }

  private getDefaultLanguage(): LanguageCode {
    return this.defaultLanguage;
  }

  /** A display-only copy; stored answers stay keyed by default-language text. */
  private getDisplayField(field: FormFieldResponses): FormFieldResponses {
    const resolved = resolveFieldText(
      this.conversationManager.getConversation().form,
      this.getLanguage(),
      field,
    );

    return {
      ...field,
      fieldName: resolved.fieldName,
      fieldDescription: resolved.fieldDescription,
    };
  }

  private getRepeatableGroupMessages(): RepeatableGroupMessages {
    return createRepeatableGroupMessages(
      this.translator,
    ) as unknown as RepeatableGroupMessages;
  }

  private getVideoFieldMessages(): VideoFieldMessages {
    return createVideoFieldMessages(
      this.translator,
    ) as unknown as VideoFieldMessages;
  }

  private getPhotoFieldMessages(): PhotoFieldMessages {
    return createPhotoFieldMessages(
      this.translator,
    ) as unknown as PhotoFieldMessages;
  }

  private getNumberFieldMessages(): NumberFieldMessagesShape {
    return createNumberFieldMessages(this.translator);
  }

  private getRepeatableGroupDisplayChildLabels(
    field: FormFieldResponses,
  ): Record<string, string> {
    return resolveFieldText(
      this.conversationManager.getConversation().form,
      this.getLanguage(),
      field,
    ).childFields;
  }

  public async initialize(): Promise<
    AsyncIterableStream<InferUIMessageChunk<ConversationServiceUIMessage>>
  > {
    // First check if conversation is already initialized
    if (this.conversationManager.getConversation().transcript.length > 0) {
      this.logger.error("Conversation already initialized");
      throw new Error("Conversation already initialized");
    }

    const firstEmptyField = this.conversationManager.getNextEmptyField();
    if (!firstEmptyField) {
      this.logger.error("No empty field exists for initialization");
      throw new Error(
        "Unable to generate initial conversation stream, there is no empty field exists.",
      );
    }
    return await this.generateFieldQuestionStream(firstEmptyField, true);
  }

  /**
   * Orchestrates the conversation flow based on user answer
   */
  public async process(
    answerText: string,
    currentFieldId: CoreConversation["formFieldResponses"][number]["id"],
  ): Promise<
    AsyncIterableStream<InferUIMessageChunk<ConversationServiceUIMessage>>
  > {
    if (this.conversationManager.checkConversationIsComplete()) {
      this.logger.error(
        "Attempted to process answer on completed conversation",
      );
      throw new Error("Conversation is already complete");
    }

    // An existing request may have switched language before processing.
    this.refreshLanguageContext();

    let validatedAnswer: {
      object: { isValid: boolean; answer: string | null };
    };

    const sanitizedAnswerText = answerText.trim();

    if (!sanitizedAnswerText) {
      this.logger.warn("Empty answer text provided");
      throw new Error("Answer cannot be empty");
    }

    const currentField = this.conversationManager.getFieldById(currentFieldId);
    if (!currentField) {
      this.logger.error("Current field not found", { fieldId: currentFieldId });
      throw new Error("Current field not found");
    }

    const displayField = this.getDisplayField(currentField);
    const groupMessages = this.getRepeatableGroupMessages();
    const groupDisplayLabels =
      currentField.fieldConfiguration.inputType ===
      inputTypeEnum.enum.repeatableGroup
        ? this.getRepeatableGroupDisplayChildLabels(currentField)
        : undefined;

    const groupAnswer =
      currentField.fieldConfiguration.inputType ===
      inputTypeEnum.enum.repeatableGroup
        ? parseRepeatableGroupAnswer(
            sanitizedAnswerText,
            currentField.fieldConfiguration.inputConfiguration,
            {
              messages: groupMessages,
              displayChildLabels: groupDisplayLabels,
            },
          )
        : null;
    const groupInputConfiguration =
      currentField.fieldConfiguration.inputType ===
      inputTypeEnum.enum.repeatableGroup
        ? currentField.fieldConfiguration.inputConfiguration
        : null;

    // The web client submits a JSON array; keep the transcript readable while
    // the field value stores the structured JSON.
    const answerForTranscript =
      groupAnswer?.isValid &&
      groupInputConfiguration &&
      sanitizedAnswerText.startsWith("[")
        ? formatRepeatableGroupEntriesForTranscript(
            groupAnswer.entries,
            groupInputConfiguration,
            groupMessages,
            groupDisplayLabels,
          )
        : sanitizedAnswerText;

    await this.conversationManager.updateCurrentFieldId(currentField.id);

    await this.conversationManager.addUserMessage(answerForTranscript);

    const sufficiency = await this.checkAnswerSufficiencyForField(
      displayField,
      sanitizedAnswerText,
    );
    if (sufficiency && !sufficiency.fallbackReason && !sufficiency.sufficient) {
      await this.conversationManager.markLastUserMessageInsufficient();
      this.logger.info("Answer marked insufficient, asking follow-up", {
        fieldId: currentField.id,
        fieldType: currentField.fieldConfiguration.inputType,
        provider: sufficiency.provider,
        model: sufficiency.model,
        confidence: sufficiency.confidence,
        latencyMs: sufficiency.latencyMs,
      });
      return await this.generateFollowupQuestionStream(currentField);
    }

    // Check if we should skip validation for this field type
    const skipValidation = shouldSkipValidation(
      currentField.fieldConfiguration.inputType,
    );

    if (skipValidation) {
      const fieldConfig = currentField.fieldConfiguration;
      if (fieldConfig.inputType === inputTypeEnum.enum.repeatableGroup) {
        if (!groupAnswer || !groupAnswer.isValid) {
          const error =
            groupAnswer && !groupAnswer.isValid
              ? groupAnswer.error
              : "The group answer is invalid";
          this.logger.info("Group answer rejected", {
            fieldId: currentField.id,
            reason: error,
          });
          return await this.generateFollowupQuestionStream(currentField, error);
        }

        validatedAnswer = {
          object: {
            isValid: true,
            answer: JSON.stringify(groupAnswer.entries),
          },
        };
      } else if (fieldConfig.inputType === inputTypeEnum.enum.rating) {
        const maxRating = fieldConfig.inputConfiguration.maxRating ?? 5;
        const ratingValidation = validateSaveExactRatingAnswer(
          sanitizedAnswerText,
          maxRating,
        );
        validatedAnswer = {
          object: {
            isValid: ratingValidation.isValid,
            answer: ratingValidation.isValid
              ? ratingValidation.answer
              : sanitizedAnswerText,
          },
        };
      } else if (fieldConfig.inputType === inputTypeEnum.enum.number) {
        const numberValidation = validateNumberAnswer(
          sanitizedAnswerText,
          fieldConfig.inputConfiguration,
        );

        if (!numberValidation.isValid) {
          const error = this.getNumberFieldMessages().error(
            numberValidation.errorCode,
            {
              min: fieldConfig.inputConfiguration.min,
              max: fieldConfig.inputConfiguration.max,
            },
          );
          this.logger.info("Number answer rejected", {
            fieldId: currentField.id,
            reason: numberValidation.errorCode,
          });
          return await this.generateFollowupQuestionStream(currentField, error);
        }

        validatedAnswer = {
          object: {
            isValid: true,
            answer: numberValidation.answer,
          },
        };
      } else if (fieldConfig.inputType === inputTypeEnum.enum.video) {
        const videoValidation = await this.validateVideoAnswer({
          conversationId: this.conversationManager.getConversation().id,
          organizationId:
            this.conversationManager.getConversation().organizationId,
          fieldId: currentField.id,
          fileId: sanitizedAnswerText,
        });

        if (!videoValidation.valid) {
          this.logger.info("Video answer rejected", {
            fieldId: currentField.id,
            reason: videoValidation.error,
          });
          return await this.generateFollowupQuestionStream(
            currentField,
            videoValidation.error,
          );
        }

        validatedAnswer = {
          object: {
            isValid: true,
            answer: sanitizedAnswerText,
          },
        };
      } else if (fieldConfig.inputType === inputTypeEnum.enum.photo) {
        const photoValidation = await this.validatePhotoAnswer({
          conversationId: this.conversationManager.getConversation().id,
          organizationId:
            this.conversationManager.getConversation().organizationId,
          fieldId: currentField.id,
          fileId: sanitizedAnswerText,
        });

        if (!photoValidation.valid) {
          this.logger.info("Photo answer rejected", {
            fieldId: currentField.id,
            reason: photoValidation.error,
          });
          return await this.generateFollowupQuestionStream(
            currentField,
            photoValidation.error,
          );
        }

        validatedAnswer = {
          object: {
            isValid: true,
            answer: sanitizedAnswerText,
          },
        };
      } else {
        validatedAnswer = {
          object: {
            isValid: true,
            answer: sanitizedAnswerText,
          },
        };
      }
    } else {
      validatedAnswer = await extractFieldAnswer({
        ...this.conversationManager.getConversation(),
        currentField: displayField,
        language: this.getLanguage(),
        defaultLanguage: this.getDefaultLanguage(),
        metadata: {
          ...this.getAnalyticsMetadata(),
          fieldType: extractFieldInputType(currentField) as any,
        },
        tracer: this.tracer,
      });
    }

    // 1. Invalid answer: Generate and stream followup question
    if (!validatedAnswer.object.isValid || !validatedAnswer.object.answer) {
      return await this.generateFollowupQuestionStream(currentField);
    }

    // Multiple-choice answers are always stored as the default-language value,
    // whatever language the respondent saw the label in.
    const answerToSave =
      currentField.fieldConfiguration.inputType ===
      inputTypeEnum.enum.multipleChoice
        ? normalizeMultipleChoiceAnswer(
            this.conversationManager.getConversation().form,
            currentField,
            validatedAnswer.object.answer,
          )
        : validatedAnswer.object.answer;

    // 2. Valid answer and next field exists: Save answer and generate and stream question for next field
    await this.conversationManager.saveFieldAnswer(
      currentField.id,
      answerToSave,
    );

    const nextField = this.conversationManager.getNextEmptyField();

    if (nextField) {
      return await this.generateFieldQuestionStream(nextField);
    }

    // 3. Valid answer and no next field: Save answer, mark conversation as complete
    await this.conversationManager.addAIMessage(this.endMessage);

    await this.conversationManager.markConversationComplete();

    // Conversation naming is a slow, best-effort follow-up. Callers run it
    // after the response has been sent so it cannot delay the end screen.
    if (this.includeEndMessageInStream) {
      return await this.generateEndConversationStream();
    }

    return await this.generateEmptyConversationStream();
  }

  /**
   * Switches the respondent language without advancing the field or touching
   * earlier answers. Idempotent for the current language.
   */
  public async switchLanguage(
    language: LanguageCode,
  ): Promise<
    AsyncIterableStream<InferUIMessageChunk<ConversationServiceUIMessage>>
  > {
    if (this.getLanguage() === language) {
      return this.generateEmptyConversationStream();
    }

    await this.conversationManager.setLanguage(language);
    this.refreshLanguageContext();
    return this.reaskCurrentQuestion();
  }

  /**
   * Re-asks the pending question in the current language. Never runs answer
   * extraction, never advances the field and never adds a new user message.
   */
  public async reaskCurrentQuestion(): Promise<
    AsyncIterableStream<InferUIMessageChunk<ConversationServiceUIMessage>>
  > {
    if (this.conversationManager.checkConversationIsComplete()) {
      return this.generateEmptyConversationStream();
    }

    const conversation = this.conversationManager.getConversation();
    const currentFieldId =
      conversation.currentFieldId ??
      this.conversationManager.getNextEmptyField()?.id;
    const currentField = currentFieldId
      ? this.conversationManager.getFieldById(currentFieldId)
      : undefined;

    if (!currentField || currentField.fieldValue) {
      return this.generateEmptyConversationStream();
    }

    this.refreshLanguageContext();
    const displayField = this.getDisplayField(currentField);
    const language = this.getLanguage();

    this.logger.info("Re-asking current question", {
      fieldId: currentField.id,
      language,
      fieldType: currentField.fieldConfiguration.inputType,
    });

    if (
      currentField.fieldConfiguration.inputType ===
      inputTypeEnum.enum.repeatableGroup
    ) {
      const question = formatRepeatableGroupQuestion({
        fieldName: displayField.fieldName,
        fieldDescription: displayField.fieldDescription,
        config: currentField.fieldConfiguration.inputConfiguration,
        messages: this.getRepeatableGroupMessages(),
        displayChildLabels:
          this.getRepeatableGroupDisplayChildLabels(currentField),
      });

      await this.conversationManager.replaceLastAIMessage(question, language);
      return this.createFixedTextStream(question);
    }

    if (
      currentField.fieldConfiguration.inputType === inputTypeEnum.enum.video &&
      conversation.channelType !== null
    ) {
      const question = formatVideoChannelQuestion(
        displayField,
        conversation.formId,
        this.getVideoFieldMessages(),
      );

      await this.conversationManager.replaceLastAIMessage(question, language);
      return this.createFixedTextStream(question);
    }

    if (
      currentField.fieldConfiguration.inputType === inputTypeEnum.enum.photo &&
      conversation.channelType !== null
    ) {
      const question = formatPhotoChannelQuestion(
        displayField,
        conversation.formId,
        this.getPhotoFieldMessages(),
      );

      await this.conversationManager.replaceLastAIMessage(question, language);
      return this.createFixedTextStream(question);
    }

    const streamTextResult = streamFieldQuestion(
      {
        ...conversation,
        currentField: displayField,
        isFirstQuestion: this.countConsecutiveInsufficientAnswers(true) === 0,
        language,
        defaultLanguage: this.getDefaultLanguage(),
        tone: conversation.form.tone,
        metadata: {
          ...this.getAnalyticsMetadata(),
          fieldType: extractFieldInputType(currentField) as any,
        },
        tracer: this.tracer,
      },
      this.createTextStreamFinishHandler(),
    );

    return this.createStreamingQuestionStream(
      streamTextResult,
      this.getFallbackQuestion(displayField),
      (text) => this.conversationManager.replaceLastAIMessage(text, language),
    );
  }

  private refreshLanguageContext() {
    this.translator = createTranslator(this.getLanguage());
    this.endMessage = this.resolveEndMessage();
  }

  /** The end message is stored in the transcript, so fill its placeholders. */
  private resolveEndMessage(): string {
    const { form, metaData } = this.conversationManager.getConversation();
    const formText = personalizeFormText(
      resolveFormText(form, this.getLanguage()),
      form.hiddenFields,
      metaData?.trackingParams,
    );
    return (
      (form.showCustomEndScreenMessage
        ? formText.customEndScreenMessage
        : null) ?? this.translator.t("end.completedMessage")
    );
  }

  private getFallbackQuestion(field: FormFieldResponses): string {
    return this.translator.t("ask.fallbackQuestion", {
      fieldName: field.fieldName,
      fieldDescription: field.fieldDescription,
    });
  }

  /**
   * Streams an AI-written question and guarantees visible text.
   *
   * Some models spend their whole output budget on reasoning (or the provider
   * hangs), which used to leave the viewer on an empty question forever. Only
   * text deltas are forwarded, and an empty result falls back to the field's
   * own localized name and description.
   */
  private createStreamingQuestionStream(
    streamTextResult: ReturnType<typeof streamFieldQuestion>,
    fallbackQuestion: string,
    persist: (text: string) => Promise<void>,
  ): AsyncIterableStream<InferUIMessageChunk<ConversationServiceUIMessage>> {
    const questionStream = createUIMessageStream<ConversationServiceUIMessage>({
      execute: async ({ writer }) => {
        writer.write({ type: "text-start", id: this.streamId });

        let text = "";

        try {
          for await (const delta of streamTextResult.textStream) {
            if (!delta) continue;
            text += delta;
            writer.write({
              type: "text-delta",
              delta,
              id: this.streamId,
            });
          }
        } catch (error) {
          this.logger.error("Question stream failed, using fallback", {
            error: error instanceof Error ? error.message : String(error),
          });
        }

        if (!text.trim()) {
          text = fallbackQuestion;
          writer.write({
            type: "text-delta",
            delta: fallbackQuestion,
            id: this.streamId,
          });
        }

        writer.write({ type: "text-end", id: this.streamId });
        await persist(text);
      },
    });

    return questionStream as AsyncIterableStream<
      InferUIMessageChunk<ConversationServiceUIMessage>
    >;
  }

  /**
   * Runs the form's answer sufficiency check when it is enabled for the form.
   * Returns null when no check should run.
   *
   * Only fields that go through AI extraction are checked. Structural fields
   * (rating, date, choice, file upload) save exact values and must keep the
   * current behaviour; a file id, for example, is not something a decision
   * model can judge.
   */
  private async checkAnswerSufficiencyForField(
    displayField: FormFieldResponses,
    answerText: string,
  ): Promise<AnswerSufficiencyResult | null> {
    if (shouldSkipValidation(displayField.fieldConfiguration.inputType)) {
      return null;
    }

    const conversation = this.conversationManager.getConversation();
    const provider =
      conversation.form.answerCheckProvider ?? DEFAULT_ANSWER_CHECK_PROVIDER;

    if (provider === "none") {
      return null;
    }

    const insufficientCount = this.countConsecutiveInsufficientAnswers();
    if (insufficientCount >= MAX_INSUFFICIENT_FOLLOWUPS) {
      this.logger.info("decision:sufficiency:cap_reached", {
        fieldId: displayField.id,
        provider,
        count: insufficientCount,
      });
      return null;
    }

    return await this.checkAnswerSufficiency({
      fieldQuestion: this.getCurrentFieldQuestion(displayField),
      fieldType: displayField.fieldConfiguration.inputType,
      answer: answerText,
      // The latest entry is the answer we just added; don't send it twice.
      recentTurns: conversation.transcript.slice(0, -1).slice(-6),
      provider,
      fieldId: displayField.id,
      metadata: this.getAnalyticsMetadata(),
    });
  }

  /**
   * Counts trailing user replies that the decision model already marked
   * insufficient. The current reply is excluded by default because in
   * `process` it has just been added and has not been checked yet. A re-ask
   * passes `includeLastUserReply` so a pending follow-up stays a follow-up.
   */
  private countConsecutiveInsufficientAnswers(
    includeLastUserReply = false,
  ): number {
    const transcript = this.conversationManager.getConversation().transcript;
    const lastUserMessageIndex = transcript.findLastIndex(
      (message) => message.role === "user",
    );

    if (lastUserMessageIndex < 0) {
      return 0;
    }

    let count = 0;

    for (
      let index = includeLastUserReply
        ? lastUserMessageIndex
        : lastUserMessageIndex - 1;
      index >= 0;
      index -= 1
    ) {
      const message = transcript[index];

      if (!message || message.role !== "user") {
        continue;
      }

      if (message.answerCheck !== "insufficient") {
        break;
      }

      count += 1;
    }

    return count;
  }

  /**
   * Prefer the actual question that was asked, falling back to the field
   * definition when the transcript has no assistant message.
   */
  private getCurrentFieldQuestion(displayField: FormFieldResponses): string {
    const transcript = this.conversationManager.getConversation().transcript;
    const lastAssistantMessage = [...transcript]
      .reverse()
      .find((message) => message.role === "assistant");

    return (
      lastAssistantMessage?.content ||
      `${displayField.fieldName}: ${displayField.fieldDescription}`
    );
  }

  /**
   * Generates a followup question for invalid answers
   */
  private async generateFollowupQuestionStream(
    currentField: FormFieldResponses,
    validationError?: string,
  ): Promise<
    AsyncIterableStream<InferUIMessageChunk<ConversationServiceUIMessage>>
  > {
    const displayField = this.getDisplayField(currentField);

    if (
      currentField.fieldConfiguration.inputType ===
      inputTypeEnum.enum.repeatableGroup
    ) {
      const messages = this.getRepeatableGroupMessages();
      const displayChildLabels =
        this.getRepeatableGroupDisplayChildLabels(currentField);
      const question = validationError
        ? formatRepeatableGroupReprompt({
            error: validationError,
            config: currentField.fieldConfiguration.inputConfiguration,
            messages,
            displayChildLabels,
          })
        : formatRepeatableGroupQuestion({
            fieldName: displayField.fieldName,
            fieldDescription: displayField.fieldDescription,
            config: currentField.fieldConfiguration.inputConfiguration,
            messages,
            displayChildLabels,
          });

      await this.conversationManager.addAIMessage(question);
      return this.createFixedTextStream(question);
    }

    if (
      currentField.fieldConfiguration.inputType === inputTypeEnum.enum.video
    ) {
      const conversation = this.conversationManager.getConversation();
      const question = formatVideoReprompt({
        field: displayField,
        formId: conversation.formId,
        isChannel: conversation.channelType !== null,
        error: validationError,
        messages: this.getVideoFieldMessages(),
      });

      await this.conversationManager.addAIMessage(question);
      return this.createFixedTextStream(question);
    }

    if (
      currentField.fieldConfiguration.inputType === inputTypeEnum.enum.photo
    ) {
      const conversation = this.conversationManager.getConversation();
      const question = formatPhotoReprompt({
        field: displayField,
        formId: conversation.formId,
        isChannel: conversation.channelType !== null,
        error: validationError,
        messages: this.getPhotoFieldMessages(),
      });

      await this.conversationManager.addAIMessage(question);
      return this.createFixedTextStream(question);
    }

    if (
      currentField.fieldConfiguration.inputType === inputTypeEnum.enum.number
    ) {
      const question = this.getNumberFieldMessages().reprompt(validationError);

      await this.conversationManager.addAIMessage(question);
      return this.createFixedTextStream(question);
    }

    const streamTextResult = streamFieldQuestion(
      {
        ...this.conversationManager.getConversation(),
        currentField: displayField,
        isFirstQuestion: false,
        language: this.getLanguage(),
        defaultLanguage: this.getDefaultLanguage(),
        tone: this.conversationManager.getConversation().form.tone,
        metadata: {
          ...this.getAnalyticsMetadata(),
          fieldType: extractFieldInputType(currentField),
        },
        tracer: this.tracer,
      },
      this.createTextStreamFinishHandler(),
    );

    return this.createStreamingQuestionStream(
      streamTextResult,
      this.getFallbackQuestion(displayField),
      (text) => this.conversationManager.addAIMessage(text),
    );
  }

  /**
   * Generates a question for the next field
   */
  private async generateFieldQuestionStream(
    nextField: FormFieldResponses,
    isFirstQuestion = true,
  ): Promise<
    AsyncIterableStream<InferUIMessageChunk<ConversationServiceUIMessage>>
  > {
    await this.conversationManager.updateCurrentFieldId(nextField.id);

    const displayField = this.getDisplayField(nextField);

    if (
      nextField.fieldConfiguration.inputType ===
      inputTypeEnum.enum.repeatableGroup
    ) {
      const question = formatRepeatableGroupQuestion({
        fieldName: displayField.fieldName,
        fieldDescription: displayField.fieldDescription,
        config: nextField.fieldConfiguration.inputConfiguration,
        messages: this.getRepeatableGroupMessages(),
        displayChildLabels:
          this.getRepeatableGroupDisplayChildLabels(nextField),
      });

      await this.conversationManager.addAIMessage(question);
      return this.createFixedTextStream(question);
    }

    if (
      nextField.fieldConfiguration.inputType === inputTypeEnum.enum.video &&
      this.conversationManager.getConversation().channelType !== null
    ) {
      const question = formatVideoChannelQuestion(
        displayField,
        this.conversationManager.getConversation().formId,
        this.getVideoFieldMessages(),
      );

      await this.conversationManager.addAIMessage(question);
      return this.createFixedTextStream(question);
    }

    if (
      nextField.fieldConfiguration.inputType === inputTypeEnum.enum.photo &&
      this.conversationManager.getConversation().channelType !== null
    ) {
      const question = formatPhotoChannelQuestion(
        displayField,
        this.conversationManager.getConversation().formId,
        this.getPhotoFieldMessages(),
      );

      await this.conversationManager.addAIMessage(question);
      return this.createFixedTextStream(question);
    }

    const streamTextResult = streamFieldQuestion(
      {
        ...this.conversationManager.getConversation(),
        currentField: displayField,
        isFirstQuestion,
        language: this.getLanguage(),
        defaultLanguage: this.getDefaultLanguage(),
        tone: this.conversationManager.getConversation().form.tone,
        metadata: {
          ...this.getAnalyticsMetadata(),
          fieldType: extractFieldInputType(nextField) as any,
        },
        tracer: this.tracer,
      },
      this.createTextStreamFinishHandler(),
    );

    return this.createStreamingQuestionStream(
      streamTextResult,
      this.getFallbackQuestion(displayField),
      (text) => this.conversationManager.addAIMessage(text),
    );
  }

  /**
   * Completes the conversation and returns end message stream
   */
  private async generateEndConversationStream(): Promise<
    AsyncIterableStream<InferUIMessageChunk<ConversationServiceUIMessage>>
  > {
    return this.createFixedTextStream(this.endMessage);
  }

  /**
   * Streams text that was produced without the AI model (structural fields
   * such as repeatable groups use fixed copy).
   */
  private createFixedTextStream(
    text: string,
  ): AsyncIterableStream<InferUIMessageChunk<ConversationServiceUIMessage>> {
    const fixedTextStream = createUIMessageStream<ConversationServiceUIMessage>(
      {
        execute: async ({ writer }) => {
          writer.write({
            type: "text-start",
            id: this.streamId,
          });
          writer.write({
            type: "text-delta",
            delta: text,
            id: this.streamId,
          });
          writer.write({
            type: "text-end",
            id: this.streamId,
          });
        },
      },
    );

    return fixedTextStream as AsyncIterableStream<
      InferUIMessageChunk<ConversationServiceUIMessage>
    >;
  }

  /**
   * A completed conversation sends its final snapshot through
   * `onUpdateConversation`. Web clients do not need an extra chat message; they
   * switch to the end screen as soon as that snapshot is persisted.
   */
  private async generateEmptyConversationStream(): Promise<
    AsyncIterableStream<InferUIMessageChunk<ConversationServiceUIMessage>>
  > {
    const emptyStream = createUIMessageStream<ConversationServiceUIMessage>({
      execute: async () => {
        // The final conversation snapshot is sent through onUpdateConversation.
      },
    });

    return emptyStream as AsyncIterableStream<
      InferUIMessageChunk<ConversationServiceUIMessage>
    >;
  }

  /**
   * Creates a streaming callback that will be called when text streaming ends
   * this will prevent streaming from ending before we have a chance to do something,
   * E.g. sending final stream message or updating conversation data in the database
   */
  private createTextStreamFinishHandler() {
    return async () => {
      await this.conversationManager.updateConversation();
    };
  }

  public async generateAndUpdateConversationName(
    /**
     * Persist the generated name through a path that still works after the
     * response stream has closed. When omitted, the manager broadcasts and
     * updates through the regular conversation callback.
     */
    persistName?: (name: string) => Promise<void>,
  ) {
    const conversation = this.conversationManager.getConversation();

    try {
      const result = await generateConversationName({
        formOverview: conversation.form.overview,
        transcript: conversation.transcript,
        formFieldResponses: conversation.formFieldResponses,
        outputLanguage: this.getDefaultLanguage(),
        metadata: this.getAnalyticsMetadata(),
        tracer: this.tracer,
      });

      if (persistName) {
        await persistName(result.object.name);
      } else {
        await this.conversationManager.updateConversationName(
          result.object.name,
        );
      }
    } catch (error) {
      this.logger.error("generateConversationName failed", {
        error: error instanceof Error ? error.message : String(error),
      });
      // Don't throw error to avoid breaking conversation completion flow
    }
  }
}
