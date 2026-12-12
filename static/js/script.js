
const requirementForm = document.getElementById("requirementForm");

requirementForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const instructions = document
        .getElementById("projectInstructions")
        .value.trim();

    if (!instructions) {
        alert("Please enter your project instructions.");
        return;
    }

    const button = document.querySelector(".analyze-button");

    button.disabled = true;
    button.textContent = "Analyzing...";

    document.getElementById("clarifiedRequirements").textContent =
        "Analyzing your requirements...";

    try {
        const response = await fetch("/analyze", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                instructions: instructions
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Analysis failed.");
        }

        const cleanedResult = data.result
            .replace(/^```(?:json)?\s*/i, "")
            .replace(/\s*```$/, "");

        try {
            const result = JSON.parse(cleanedResult);

            document.getElementById("clarifiedRequirements").textContent =
                result.clarified_requirements;

            document.getElementById("missingInformation").textContent =
                result.missing_information;

            document.getElementById("aiSuggestions").textContent =
                result.ai_suggestions;

        } catch {
            document.getElementById("clarifiedRequirements").textContent =
                data.result;

            document.getElementById("missingInformation").textContent =
                "Please review the AI response above.";

            document.getElementById("aiSuggestions").textContent =
                "Try analyzing your instructions again if needed.";
        }

        document.getElementById("results").scrollIntoView({
            behavior: "smooth"
        });

    } catch (error) {
        alert(error.message);

        document.getElementById("clarifiedRequirements").textContent =
            "Analysis could not be completed.";

    } finally {
        button.disabled = false;
        button.textContent = "Analyze Requirements";
    }
});



// Copy complete AI analysis results
const copyResultsButton = document.getElementById("copyResultsButton");

if (copyResultsButton) {
    copyResultsButton.addEventListener("click", async function () {

        const clarified = document.getElementById("clarifiedRequirements").innerText;
        const missing = document.getElementById("missingInformation").innerText;
        const suggestions = document.getElementById("aiSuggestions").innerText;

        const completeResults = `
BRIEFREADY - REQUIREMENT ANALYSIS RESULTS

CLARIFIED REQUIREMENTS
${clarified}

MISSING INFORMATION
${missing}

AI SUGGESTIONS
${suggestions}
`;

        try {
            await navigator.clipboard.writeText(completeResults);
            alert("Results copied successfully!");
        } catch (error) {
            alert("Unable to copy results. Please try again.");
        }
    });
}

const downloadResultsButton = document.getElementById("downloadResultsButton");

if (downloadResultsButton) {
    downloadResultsButton.addEventListener("click", function () {

        const clarified = document.getElementById("clarifiedRequirements").innerText;
        const missing = document.getElementById("missingInformation").innerText;
        const suggestions = document.getElementById("aiSuggestions").innerText;

        const completeResults = `
BRIEFREADY - REQUIREMENT ANALYSIS RESULTS

CLARIFIED REQUIREMENTS
${clarified}

MISSING INFORMATION
${missing}

AI SUGGESTIONS
${suggestions}
`;

        const file = new Blob([completeResults], {
            type: "text/plain"
        });

        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = "BRIEFREADY_Analysis.txt";

        link.click();

        URL.revokeObjectURL(link.href);
    });
}

