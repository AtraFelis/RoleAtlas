package com.roleatlas.collector.service;

import com.roleatlas.common.BatchTriggerType;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

@Component
@Order(2)
@ConditionalOnProperty(name = "roleatlas.batch.run-once", havingValue = "true")
public class BatchOnceRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(BatchOnceRunner.class);

    private final BatchOrchestrator batchOrchestrator;

    public BatchOnceRunner(BatchOrchestrator batchOrchestrator) {
        this.batchOrchestrator = batchOrchestrator;
    }

    @Override
    public void run(ApplicationArguments args) {
        log.info("Starting one-shot manual CLI batch execution (batch-once profile).");
        batchOrchestrator.runBatch(BatchTriggerType.MANUAL_CLI);
    }
}
