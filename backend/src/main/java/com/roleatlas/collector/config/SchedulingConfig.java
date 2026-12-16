package com.roleatlas.collector.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "roleatlas.batch.scheduling-enabled", havingValue = "true", matchIfMissing = true)
public class SchedulingConfig {
}
