package com.roleatlas.extraction.config;

import com.google.genai.Client;
import com.google.genai.types.HttpOptions;
import com.google.genai.types.HttpRetryOptions;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.model.chat.client.autoconfigure.ChatClientBuilderConfigurer;
import org.springframework.ai.model.google.genai.autoconfigure.chat.GoogleGenAiConnectionProperties;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.util.StringUtils;

import java.util.List;

@Configuration
public class LlmClientConfig {

    private static final Logger log = LoggerFactory.getLogger(LlmClientConfig.class);
    private static final String GEMINI_API_VERSION = "v1beta";

    /**
     * Overrides GoogleGenAiChatAutoConfiguration's default Client bean to disable the
     * Google GenAI Java SDK's implicit 5-attempt retry on HTTP 429 / timeouts.
     * Rate-limit retry and immediate RPD pause are owned exclusively by LlmExtractionService.
     */
    @Bean(destroyMethod = "close")
    @ConditionalOnProperty(name = "spring.ai.model.chat", havingValue = "google-genai")
    public Client googleGenAiClient(
            GoogleGenAiConnectionProperties connectionProperties,
            LlmProperties llmProperties
    ) {
        if (!StringUtils.hasText(connectionProperties.getApiKey())) {
            throw new IllegalStateException(
                    "ROLEATLAS_GOOGLE_GENAI_API_KEY (or GEMINI_API_KEY) is required when roleatlas.llm.provider=google-genai"
            );
        }

        HttpOptions.Builder httpOptions = HttpOptions.builder()
                .apiVersion(GEMINI_API_VERSION)
                .timeout(Math.toIntExact(llmProperties.timeoutMs()))
                .retryOptions(HttpRetryOptions.builder().attempts(1).build());

        if (StringUtils.hasText(llmProperties.googleGenaiBaseUrl())) {
            httpOptions.baseUrl(llmProperties.googleGenaiBaseUrl());
        }

        log.info("Initializing Google GenAI Client with SDK retries disabled (attempts=1, timeoutMs={}, customBaseUrl={})",
                llmProperties.timeoutMs(), StringUtils.hasText(llmProperties.googleGenaiBaseUrl()));

        return Client.builder()
                .apiKey(connectionProperties.getApiKey())
                .httpOptions(httpOptions.build())
                .build();
    }

    @Bean
    public ActiveLlmDescriptor activeLlmDescriptor(
            LlmProperties llmProperties,
            ObjectProvider<ChatModel> chatModelsProvider,
            Environment environment
    ) {
        List<ChatModel> chatModels = chatModelsProvider.orderedStream().toList();
        if (!llmProperties.isEnabled() && chatModels.isEmpty()) {
            return ActiveLlmDescriptor.disabled();
        }
        if (chatModels.size() != 1) {
            throw new IllegalStateException(
                    "Expected exactly 1 active ChatModel for roleatlas.llm.provider='"
                            + llmProperties.provider() + "', but found " + chatModels.size()
                            + ". Automatic fallback between LLM providers is forbidden."
            );
        }
        String provider = llmProperties.isEnabled() ? llmProperties.provider() : "custom-test";
        String modelName = resolveModelName(provider, environment, chatModels.getFirst());
        return new ActiveLlmDescriptor(provider, modelName, true);
    }

    @Bean
    public ObjectProviderHolder activeChatClientHolder(
            ActiveLlmDescriptor descriptor,
            ObjectProvider<ChatModel> chatModelsProvider,
            ObjectProvider<ChatClientBuilderConfigurer> configurerProvider
    ) {
        if (!descriptor.enabled()) {
            return new ObjectProviderHolder(null);
        }
        List<ChatModel> chatModels = chatModelsProvider.orderedStream().toList();
        if (chatModels.size() != 1) {
            throw new IllegalStateException(
                    "Expected exactly 1 active ChatModel, but found " + chatModels.size()
            );
        }
        ChatClient.Builder builder = ChatClient.builder(chatModels.getFirst());
        ChatClientBuilderConfigurer configurer = configurerProvider.getIfAvailable();
        if (configurer != null) {
            builder = configurer.configure(builder);
        }
        log.info("Configured single active ChatClient: provider={}, model={}",
                descriptor.provider(), descriptor.modelName());
        return new ObjectProviderHolder(builder.build());
    }

    private String resolveModelName(String provider, Environment env, ChatModel chatModel) {
        String fromEnv = switch (provider) {
            case "google-genai" -> env.getProperty("spring.ai.google.genai.chat.model");
            case "openai" -> env.getProperty("spring.ai.openai.chat.model");
            case "anthropic" -> env.getProperty("spring.ai.anthropic.chat.model");
            case "ollama" -> env.getProperty("spring.ai.ollama.chat.model");
            default -> null;
        };
        if (StringUtils.hasText(fromEnv)) {
            return fromEnv;
        }
        return chatModel.getClass().getSimpleName();
    }

    public record ObjectProviderHolder(ChatClient chatClient) {
        public boolean isAvailable() {
            return chatClient != null;
        }
    }
}
