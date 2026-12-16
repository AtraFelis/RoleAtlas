package com.roleatlas;

import com.roleatlas.common.BatchRunStatus;
import com.roleatlas.common.BatchTriggerType;
import com.roleatlas.posting.domain.BatchRun;
import com.roleatlas.posting.repository.BatchRunRepository;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.NONE,
        properties = {
                "roleatlas.ats.sync-on-startup=false",
                "roleatlas.batch.run-once=true",
                "roleatlas.batch.scheduling-enabled=false"
        }
)
@ActiveProfiles({"test", "batch-once"})
class BatchOnceProfileIntegrationTest extends PostgresIntegrationTestBase {

    private static final HttpServer EMPTY_MOCK_SERVER;

    static {
        try {
            EMPTY_MOCK_SERVER = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            EMPTY_MOCK_SERVER.createContext("/", exchange -> {
                String path = exchange.getRequestURI().getPath();
                String payload = path.startsWith("/v0/postings/") ? "[]" : "{\"jobs\":[]}";
                byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json; charset=utf-8");
                exchange.sendResponseHeaders(200, bytes.length);
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(bytes);
                }
            });
            EMPTY_MOCK_SERVER.start();
        } catch (IOException e) {
            throw new IllegalStateException("Failed to start empty mock server", e);
        }
    }

    @AfterAll
    static void stopMockServer() {
        EMPTY_MOCK_SERVER.stop(0);
    }

    @DynamicPropertySource
    static void overrideCollectorUrls(DynamicPropertyRegistry registry) {
        String baseUrl = "http://127.0.0.1:" + EMPTY_MOCK_SERVER.getAddress().getPort();
        registry.add("roleatlas.collector.greenhouse-base-url", () -> baseUrl);
        registry.add("roleatlas.collector.lever-base-url", () -> baseUrl);
        registry.add("roleatlas.collector.ashby-base-url", () -> baseUrl);
    }

    @Autowired
    private BatchRunRepository batchRunRepository;

    @AfterEach
    void cleanup() {
        batchRunRepository.deleteAll();
    }

    @Test
    void batchOnceProfileRunsManualCliBatchOnStartupWithoutWebServer() {
        List<BatchRun> runs = batchRunRepository.findAll();

        assertThat(runs).isNotEmpty();
        assertThat(runs).anySatisfy(run -> {
            assertThat(run.getTriggerType()).isEqualTo(BatchTriggerType.MANUAL_CLI);
            assertThat(run.getStatus()).isEqualTo(BatchRunStatus.COMPLETED);
            assertThat(run.getFinishedAt()).isNotNull();
        });
    }
}
