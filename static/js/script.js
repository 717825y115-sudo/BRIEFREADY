
const requirementForm = document.getElementById("requirementForm");

let currentInstructions = "";
let latestResult = null;

const MAX_RETRIES = 3;
const RETRY_DELAY = 2000;


// =========================================
// API REQUEST WITH AUTOMATIC RETRIES
// =========================================

function delay(milliseconds) {
    return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function apiRequest(url, options) {
    let lastError;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            const response = await fetch(url, options);

            let data;

            try {
                data = await response.json();
            } catch {
                throw new Error("The server returned an invalid response.");
            }

            if (!response.ok) {
                const error = new Error(
                    data.error || "The request could not be completed."
                );

                error.status = response.status;
                throw error;
            }

            return data;

        } catch (error) {
            lastError = error;

            const temporaryError =
                error.status === 503 ||
                error.status === 502 ||
                error.status === 504 ||
                error.status === 429 ||
                !error.status;

            if (!temporaryError || attempt === MAX_RETRIES) {
                break;
            }

            console.warn(
                `Temporary server issue. Retrying (${attempt}/${MAX_RETRIES})...`
            );

            await delay(RETRY_DELAY * attempt);
        }
    }

    if (
        lastError?.status === 503 ||
        lastError?.status === 429 ||
        lastError?.status === 502 ||
        lastError?.status === 504
    ) {
        throw new Error(
            "The AI service is temporarily experiencing high demand. " +
            "Please wait a moment and try again."
        );
    }

    if (!lastError?.status) {
        throw new Error(
            "Unable to connect to the server. Please check your internet connection and try again."
        );
    }

    throw lastError;
}


// =========================================
// SAFE CONTENT DISPLAY
// =========================================

function displayContent(container, content) {
    container.replaceChildren();

    if (
        content === null ||
        content === undefined ||
        content === ""
    ) {
        container.textContent = "No information available.";
        return;
    }

    if (Array.isArray(content)) {
        const list = document.createElement("ul");
        list.className = "result-list";

        content.forEach(item => {
            const listItem = document.createElement("li");

            if (typeof item === "object" && item !== null) {
                listItem.textContent = Object.entries(item)
                    .map(([key, value]) => {
                        return `${key.replaceAll("_", " ")}: ${
                            typeof value === "object" && value !== null
                                ? JSON.stringify(value)
                                : value
                        }`;
                    })
                    .join(" | ");
            } else {
                listItem.textContent = String(item);
            }

            list.appendChild(listItem);
        });

        container.appendChild(list);
        return;
    }

    if (typeof content === "object") {
        const list = document.createElement("ul");
        list.className = "result-list";

        Object.entries(content).forEach(([key, value]) => {
            const item = document.createElement("li");

            item.textContent =
                `${key.replaceAll("_", " ")}: ${
                    typeof value === "object" && value !== null
                        ? JSON.stringify(value)
                        : value
                }`;

            list.appendChild(item);
        });

        container.appendChild(list);
        return;
    }

    container.textContent = String(content);
}


// =========================================
// MISSING INFORMATION
// =========================================

function displayMissingInformation(content) {
    const container = document.getElementById("missingInformation");

    container.replaceChildren();

    if (!content || (Array.isArray(content) && !content.length)) {
        container.textContent = "No missing information identified.";
        return;
    }

    if (Array.isArray(content)) {
        content.forEach((item, index) => {
            const card = document.createElement("div");
            card.className = "missing-item";

            if (typeof item === "object" && item !== null) {
                const fields = [
                    ["area", "Area", "missing-area"],
                    ["missing_detail", "Missing detail", "missing-detail"],
                    ["why_it_matters", "Why it matters", "missing-impact"],
                    ["what_to_specify", "What you should specify", "missing-action"],
                    ["priority", "Priority", "missing-priority"]
                ];

                fields.forEach(([key, label, className]) => {
                    if (item[key] !== undefined) {
                        const paragraph = document.createElement("p");
                        paragraph.className = className;

                        const strong = document.createElement("strong");
                        strong.textContent = `${label}: `;

                        paragraph.appendChild(strong);
                        paragraph.appendChild(
                            document.createTextNode(String(item[key]))
                        );

                        card.appendChild(paragraph);
                    }
                });

                if (!card.childNodes.length) {
                    card.textContent = JSON.stringify(item);
                }
            } else {
                card.textContent = `${index + 1}. ${item}`;
            }

            container.appendChild(card);
        });

        return;
    }

    container.textContent = String(content);
}


// =========================================
// QUALITY SCORE
// =========================================

function displayQualityScore(result) {
    const section = document.getElementById("qualityScoreSection");
    const breakdown = result.score_breakdown || {};

    document.getElementById("qualityScore").textContent =
        result.quality_score ?? 0;

    document.getElementById("scoreExplanation").textContent =
        result.score_explanation || "No score explanation available.";

    document.getElementById("clarityScore").textContent =
        breakdown.clarity ?? 0;

    document.getElementById("completenessScore").textContent =
        breakdown.completeness ?? 0;

    document.getElementById("specificityScore").textContent =
        breakdown.specificity ?? 0;

    document.getElementById("testabilityScore").textContent =
        breakdown.testability ?? 0;

    section.hidden = false;
}


// =========================================
// PROJECT REPORT
// =========================================

function displayProjectReport(report) {
    const section = document.getElementById("projectReportSection");

    if (!report || typeof report !== "object") {
        section.hidden = true;
        return;
    }

    document.getElementById("reportProjectTitle").textContent =
        report.project_title || "Project Report";

    displayContent(
        document.getElementById("reportObjectives"),
        report.objectives
    );

    displayContent(
        document.getElementById("reportUserRoles"),
        report.user_roles
    );

    displayContent(
        document.getElementById("reportFunctional"),
        report.functional_requirements
    );

    displayContent(
        document.getElementById("reportNonFunctional"),
        report.non_functional_requirements
    );

    displayContent(
        document.getElementById("reportTechnical"),
        report.technical_requirements
    );

    displayContent(
        document.getElementById("reportAcceptance"),
        report.acceptance_criteria
    );

    displayContent(
        document.getElementById("reportRisks"),
        report.risks_and_assumptions
    );

    section.hidden = false;
}


// =========================================
// FOLLOW-UP QUESTIONS
// =========================================

function displayFollowUpQuestions(questions) {
    const section = document.getElementById("followUpSection");
    const container = document.getElementById("followUpQuestions");

    container.replaceChildren();

    if (!Array.isArray(questions) || !questions.length) {
        section.hidden = true;
        return;
    }

    section.hidden = false;

    questions.forEach((item, index) => {
        const wrapper = document.createElement("article");
        wrapper.className = "follow-up-question";

        const top = document.createElement("div");
        top.className = "follow-up-question-top";

        const number = document.createElement("span");
        number.className = "question-number";
        number.textContent = String(index + 1).padStart(2, "0");

        const priority = document.createElement("span");
        const priorityValue = item.priority || "Medium";

        priority.className =
            "question-priority priority-" +
            String(priorityValue).toLowerCase();

        priority.textContent = priorityValue + " priority";

        top.appendChild(number);
        top.appendChild(priority);

        const heading = document.createElement("h3");
        heading.className = "follow-up-heading";
        heading.textContent =
            item.question || "Additional information needed.";

        const explanation = document.createElement("p");
        explanation.className = "follow-up-explanation";
        explanation.textContent =
            item.why_needed || "Please provide more details.";

        const answerLabel = document.createElement("label");
        answerLabel.className = "follow-up-label";
        answerLabel.textContent = "Your answer";

        const answer = document.createElement("textarea");
        answer.className = "follow-up-answer";
        answer.rows = 4;
        answer.placeholder = "Type your answer here...";
        answer.dataset.question = item.question || "";
        answer.setAttribute(
            "aria-label",
            `Answer to question ${index + 1}`
        );

        answerLabel.appendChild(answer);

        wrapper.appendChild(top);
        wrapper.appendChild(heading);
        wrapper.appendChild(explanation);
        wrapper.appendChild(answerLabel);

        container.appendChild(wrapper);
    });
}


// =========================================
// DISPLAY COMPLETE ANALYSIS
// =========================================

function displayAnalysis(result) {
    if (!result || typeof result !== "object") {
        throw new Error("The AI returned an invalid analysis.");
    }

    latestResult = result;

    document.getElementById("clarifiedRequirements").textContent =
        result.clarified_requirements || "No requirements generated.";

    displayMissingInformation(result.missing_information);

    document.getElementById("aiSuggestions").textContent =
        result.ai_suggestions || "No suggestions available.";

    displayQualityScore(result);

    displayProjectReport(result.project_report);

    displayFollowUpQuestions(result.follow_up_questions || []);
}


// =========================================
// INITIAL REQUIREMENT ANALYSIS
// =========================================

requirementForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    currentInstructions = document
        .getElementById("projectInstructions")
        .value.trim();

    if (!currentInstructions) {
        alert("Please enter your project instructions.");
        return;
    }

    const button = requirementForm.querySelector(
        'button[type="submit"]'
    );

    button.disabled = true;
    button.textContent = "Analyzing...";

    document.getElementById("clarifiedRequirements").textContent =
        "Analyzing your requirements...";

    document.getElementById("missingInformation").textContent =
        "Checking for missing information...";

    document.getElementById("aiSuggestions").textContent =
        "Generating useful suggestions...";

    document.getElementById("followUpSection").hidden = true;
    document.getElementById("qualityScoreSection").hidden = true;
    document.getElementById("projectReportSection").hidden = true;

    latestResult = null;

    try {
        const data = await apiRequest("/analyze", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                instructions: currentInstructions
            })
        });

        const result = typeof data.result === "string"
            ? JSON.parse(data.result)
            : data.result;

        displayAnalysis(result);

        document.getElementById("results").scrollIntoView({
            behavior: "smooth"
        });

    } catch (error) {
        console.error("Analysis error:", error);

        document.getElementById("clarifiedRequirements").textContent =
            "Analysis could not be completed.";

        document.getElementById("missingInformation").textContent =
            "Please try the analysis again.";

        document.getElementById("aiSuggestions").textContent =
            "Suggestions will appear after successful analysis.";

        alert(error.message);

    } finally {
        button.disabled = false;
        button.innerHTML =
            "<span>✦</span> Analyze Requirements <span>→</span>";
    }
});


// =========================================
// REFINE REQUIREMENTS
// =========================================

const refineButton = document.getElementById("refineButton");

if (refineButton) {
    refineButton.addEventListener("click", async function () {

        const answerBoxes = document.querySelectorAll(
            ".follow-up-answer"
        );

        const answers = Array.from(answerBoxes).map(box => ({
            question: box.dataset.question,
            answer: box.value.trim()
        }));

        if (!answers.length || answers.some(item => !item.answer)) {
            alert("Please answer all the follow-up questions before refining.");
            return;
        }

        refineButton.disabled = true;
        refineButton.textContent = "Refining Requirements...";

        try {
            const data = await apiRequest("/refine", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    instructions: currentInstructions,
                    answers: answers
                })
            });

            const result = typeof data.result === "string"
                ? JSON.parse(data.result)
                : data.result;

            displayAnalysis(result);

            document.getElementById("results").scrollIntoView({
                behavior: "smooth"
            });

            alert("Your requirements have been successfully refined!");

        } catch (error) {
            console.error("Refinement error:", error);
            alert(error.message);

        } finally {
            refineButton.disabled = false;
            refineButton.textContent = "Refine Requirements →";
        }
    });
}


// =========================================
// COLLECT ANALYSIS RESULTS
// =========================================

function getCompleteResults() {
    const clarified = document.getElementById(
        "clarifiedRequirements"
    ).innerText;

    const missing = document.getElementById(
        "missingInformation"
    ).innerText;

    const suggestions = document.getElementById(
        "aiSuggestions"
    ).innerText;

    return `
BRIEFREADY - REQUIREMENT ANALYSIS RESULTS

CLARIFIED REQUIREMENTS
${clarified}

MISSING INFORMATION
${missing}

AI SUGGESTIONS
${suggestions}

QUALITY SCORE
${latestResult?.quality_score ?? "Not available"} / 100

SCORE EXPLANATION
${latestResult?.score_explanation ?? "Not available"}

PROJECT REPORT
${JSON.stringify(latestResult?.project_report ?? {}, null, 2)}
`;
}


// =========================================
// COPY RESULTS
// =========================================

const copyResultsButton = document.getElementById(
    "copyResultsButton"
);

if (copyResultsButton) {
    copyResultsButton.addEventListener("click", async function () {
        try {
            await navigator.clipboard.writeText(getCompleteResults());
            alert("Results copied successfully!");
        } catch (error) {
            alert("Unable to copy results. Please try again.");
        }
    });
}


// =========================================
// DOWNLOAD TXT RESULTS
// =========================================

const downloadResultsButton = document.getElementById(
    "downloadResultsButton"
);

if (downloadResultsButton) {
    downloadResultsButton.addEventListener("click", function () {
        const file = new Blob([getCompleteResults()], {
            type: "text/plain"
        });

        const url = URL.createObjectURL(file);
        const link = document.createElement("a");

        link.href = url;
        link.download = "BRIEFREADY_Analysis.txt";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
}


// =========================================
// DOWNLOAD PROJECT REPORT PDF
// =========================================

const downloadReportButton = document.getElementById(
    "downloadReportButton"
);

if (downloadReportButton) {
    downloadReportButton.addEventListener("click", async function () {

        if (!latestResult || !latestResult.project_report) {
            alert("Please analyze your project before downloading the report.");
            return;
        }

        downloadReportButton.disabled = true;
        downloadReportButton.textContent = "Generating PDF...";

        try {
            const response = await fetch("/report-pdf", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    report: latestResult.project_report
                })
            });

            if (!response.ok) {
                let errorMessage = "PDF generation failed.";

                try {
                    const errorData = await response.json();
                    errorMessage = errorData.error || errorMessage;
                } catch {
                    // Keep the default error message.
                }

                throw new Error(errorMessage);
            }

            const pdfBlob = await response.blob();
            const url = URL.createObjectURL(pdfBlob);

            const link = document.createElement("a");
            link.href = url;
            link.download = "BRIEFREADY_Project_Report.pdf";

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 1000);

        } catch (error) {
            console.error("PDF download error:", error);
            alert(error.message);

        } finally {
            downloadReportButton.disabled = false;
            downloadReportButton.textContent =
                "↓ Download Project Report (PDF)";
        }
    });
}
