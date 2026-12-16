package com.roleatlas.collector.client;

import com.roleatlas.common.AtsType;

import java.util.List;

public interface AtsClient {

    AtsType supportedType();

    List<FetchedAtsJob> fetchJobs(String boardToken);
}
