package com.roleatlas.api.controller;

import com.roleatlas.api.dto.PersonalGapRequest;
import com.roleatlas.api.dto.PersonalGapResponse;
import com.roleatlas.api.exception.InvalidRequestException;
import com.roleatlas.api.service.PersonalGapAnalysisService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/personal-gap")
public class PersonalGapController {

    private final PersonalGapAnalysisService personalGapAnalysisService;

    public PersonalGapController(PersonalGapAnalysisService personalGapAnalysisService) {
        this.personalGapAnalysisService = personalGapAnalysisService;
    }

    @PostMapping("/analyze")
    public PersonalGapResponse analyze(@RequestBody(required = false) PersonalGapRequest request) {
        if (request == null) {
            throw new InvalidRequestException("Request body must not be empty.");
        }
        return personalGapAnalysisService.analyze(request);
    }
}
