import type { CoreConversation } from "@convoform/db/src/schema";
import type { LanguageCode } from "@convoform/db/src/schema";
import type { EdgeTracer } from "@convoform/tracing";
import { ConversationManager } from "../managers/conversationManager";
import {
  ConversationService,
  type ConversationServiceDeps,
  type ConversationServiceUIMessage,
} from "./conversationService";

/**
 * ============================================
 * --------------- CORE SERVICE ---------------
 * ============================================
 *
 * Orchestrates conversation flow using ConversationService.
 * Handles streaming and auto-updating of conversation data.
 *
 */

export type CoreServiceUIMessage = ConversationServiceUIMessage;

export class CoreService {
  private streamId: string;
  private conversationManager: ConversationManager;
  private conversationService: ConversationService;

  constructor(opts: {
    conversation: CoreConversation;
    /**
     * onUpdateConversation is used to update conversation data in the database
     * If not provided, conversation data will not be updated in the database
     */
    onUpdateConversation?: ConversationManager["onUpdateConversation"];
    /**
     * Stream ID is used to identify the stream in the UI
     * If not provided, conversation ID will be used
     */
    streamId?: CoreService["streamId"];
    /**
     * Optional tracer for distributed tracing
     * If provided, spans will be recorded for AI operations
     */
    tracer?: EdgeTracer;
    /**
     * Web clients render the end screen from the conversation snapshot and do
     * not need the synthetic end message as chat text.
     */
    includeEndMessageInStream?: boolean;
    /**
     * Verifies a submitted video file belongs to this conversation and org.
     * The web route and channel server inject a database-backed validator.
     */
    validateVideoAnswer?: ConversationServiceDeps["validateVideoAnswer"];
    /**
     * Verifies a submitted photo file belongs to this conversation and org.
     * The web route and channel server inject a database-backed validator.
     */
    validatePhotoAnswer?: ConversationServiceDeps["validatePhotoAnswer"];
    /** Omit for previews and playgrounds, which must not send analytics. */
    trackEvent?: ConversationServiceDeps["trackEvent"];
    /** The organization's own AI keys, loaded next to the conversation. */
    byok?: ConversationServiceDeps["byok"];
  }) {
    this.conversationManager = new ConversationManager({
      conversation: opts.conversation,
      onUpdateConversation: this.createConversationUpdateHandler(
        opts.onUpdateConversation,
      ),
      tracer: opts.tracer,
    });
    this.streamId = opts.streamId || opts.conversation.id;
    this.conversationService = new ConversationService(
      this.conversationManager,
      this.streamId,
      opts.tracer,
      {
        includeEndMessageInStream: opts.includeEndMessageInStream,
        validateVideoAnswer: opts.validateVideoAnswer,
        validatePhotoAnswer: opts.validatePhotoAnswer,
        trackEvent: opts.trackEvent,
        byok: opts.byok,
      } satisfies ConversationServiceDeps,
    );
  }

  public async initialize() {
    return this.conversationService.initialize();
  }

  public async process(
    answerText: string,
    currentFieldId: CoreConversation["formFieldResponses"][number]["id"],
  ) {
    return await this.conversationService.process(answerText, currentFieldId);
  }

  /**
   * Switch the respondent language and re-ask the pending question without
   * advancing the field.
   */
  public async switchLanguage(language: LanguageCode) {
    return await this.conversationService.switchLanguage(language);
  }

  public isConversationComplete() {
    return this.conversationManager.checkConversationIsComplete();
  }

  /**
   * Generate and store the conversation name. This is intentionally separate
   * from `process()` so slow naming calls never block the end screen.
   */
  public async generateAndUpdateConversationName(
    persistName?: (name: string) => Promise<void>,
  ) {
    return await this.conversationService.generateAndUpdateConversationName(
      persistName,
    );
  }

  /**
   * Creates a handler that updates conversation data and automatically streams it
   */
  private createConversationUpdateHandler(
    originalCallback?: ConversationManager["onUpdateConversation"],
  ) {
    return async (conversation: CoreConversation) => {
      // Call original callback first (database update)
      if (originalCallback) {
        await originalCallback(conversation);
      }
    };
  }
}
