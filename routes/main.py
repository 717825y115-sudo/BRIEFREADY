
import json
import re
import time
from io import BytesIO
from xml.sax.saxutils import escape

from flask import (
    Blueprint,
    request,
    jsonify,
    current_app,
    send_file
)
from google import genai

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    HRFlowable
)

main = Blueprint("main", __name__)

MODEL_NAME = "gemini-3.5-flash-lite"


# Retry temporary Gemini service errors
def generate_gemini_response(client, prompt):
    max_attempts = 3

    for attempt in range(max_attempts):
        try:
            return client.models.generate_content(
                model=MODEL_NAME,
                contents=prompt
            )

        except Exception as error:
            status_code = getattr(error, "code", None)

            if status_code is None:
                status_code = getattr(error, "status_code", None)

            error_text = str(error).upper()

            temporary_error = (
                status_code in [429, 500, 502, 503, 504]
                or any(
                    code in error_text
                    for code in [
                        "429",
                        "500",
                        "502",
                        "503",
                        "504",
                        "UNAVAILABLE",
                        "RESOURCE_EXHAUSTED",
                        "DEADLINE_EXCEEDED"
                    ]
                )
            )

            if not temporary_error or attempt == max_attempts - 1:
                raise

            wait_time = 2 ** attempt

            print(
                f"Gemini temporarily unavailable. "
                f"Retrying in {wait_time} seconds "
                f"(attempt {attempt + 2}/{max_attempts})."
            )

            time.sleep(wait_time)


# Convert Gemini response into valid JSON
def parse_gemini_response(response):
    result_text = (response.text or "").strip()

    result_text = re.sub(
        r"^```(?:json)?\s*|\s*```$",
        "",
        result_text,
        flags=re.IGNORECASE
    )

    result = json.loads(result_text)

    required_keys = [
        "clarified_requirements",
        "missing_information",
        "ai_suggestions",
        "follow_up_questions",
        "quality_score",
        "score_explanation",
        "score_breakdown",
        "project_report"
    ]

    if not all(key in result for key in required_keys):
        raise ValueError("Gemini returned incomplete analysis.")

    if not isinstance(result["missing_information"], list):
        raise ValueError("Missing information must be a list.")

    if not isinstance(result["follow_up_questions"], list):
        raise ValueError("Follow-up questions must be a list.")

    return result


# Common prompt instructions for analysis and refinement
def get_analysis_instructions():
    return """
You are an experienced software project analyst.

Provide a detailed, practical and honest requirement analysis.

Do not give generic or very short answers.
Do not invent features or information that the user has not provided.
Clearly distinguish confirmed requirements from assumptions.

Check relevant areas where applicable:

1. Project objectives and scope.
2. User roles and authentication.
3. Main features and their behaviour.
4. Inputs, outputs and validations.
5. Database and data storage.
6. Security and permissions.
7. External APIs and integrations.
8. Error handling and edge cases.
9. Performance and scalability.
10. Accessibility and usability.
11. Testing and acceptance criteria.
12. Deployment and maintenance.

Return ONLY valid JSON with exactly these keys:

{
  "clarified_requirements": "Detailed and organized project requirements.",

  "missing_information": [
    {
      "area": "Specific requirement area",
      "missing_detail": "Exactly what information is missing or unclear.",
      "why_it_matters": "Explain the practical impact of this missing information.",
      "what_to_specify": "Explain what the user should provide to resolve it.",
      "priority": "High"
    }
  ],

  "ai_suggestions": "A numbered list of practical and relevant suggestions.",

  "follow_up_questions": [
    {
      "question": "A specific question for the user",
      "why_needed": "Why this information is important",
      "priority": "High"
    }
  ],

  "quality_score": 0,

  "score_explanation": "Explain the score honestly and identify weak areas.",

  "score_breakdown": {
    "clarity": 0,
    "completeness": 0,
    "specificity": 0,
    "testability": 0
  },

  "project_report": {
    "project_title": "Project title",
    "objectives": [],
    "user_roles": [],
    "functional_requirements": [],
    "non_functional_requirements": [],
    "technical_requirements": [],
    "acceptance_criteria": [],
    "risks_and_assumptions": []
  }
}

MISSING INFORMATION RULES:

- Identify all important gaps relevant to this particular project.
- Do not limit the analysis to only two or three missing details.
- Examine each relevant area separately.
- Do not repeat the same missing detail in different categories.
- Explain exactly what is unknown instead of writing vague statements.
- Explain why each missing detail affects development, users, cost,
  security, testing or project delivery.
- Tell the user exactly what information they should provide.
- Assign High, Medium or Low priority.
- Do not mark irrelevant areas as missing.
- If a detail is already specified, do not report it as missing.

SCORING RULES:

- Give a realistic score between 0 and 100.
- Each score category must be between 0 and 25.
- The total must equal the sum of the four categories.
- Clarity measures how understandable the requirements are.
- Completeness measures how many important requirements are covered.
- Specificity measures how detailed and precise the requirements are.
- Testability measures whether requirements can be verified.
- Give lower scores when important details are missing.
- Do not give high scores just to encourage the user.

FOLLOW-UP RULES:

- Ask specific questions that address actual gaps.
- Do not ask questions already answered.
- Prioritize important questions.
- Return up to 8 useful questions.
- Each question must explain why the answer is needed.

REPORT RULES:

- Include all seven report categories.
- Use clear and practical language.
- Include only information supported by the project idea.
- Identify assumptions clearly.
- Do not invent technologies, integrations or features.
- Use arrays of readable strings for report sections.
"""


# Create Gemini client
def get_gemini_client():
    api_key = current_app.config.get("GEMINI_API_KEY")

    if not api_key:
        raise ValueError("Gemini API key is not configured.")

    return genai.Client(api_key=api_key)


# Analyze original project instructions
@main.route("/analyze", methods=["POST"])
def analyze():
    data = request.get_json(silent=True)

    if not data or not isinstance(data.get("instructions"), str):
        return jsonify({
            "error": "Please enter your project instructions."
        }), 400

    instructions = data["instructions"].strip()

    if not instructions:
        return jsonify({
            "error": "Please enter your project instructions."
        }), 400

    try:
        client = get_gemini_client()

        prompt = f"""
{get_analysis_instructions()}

Analyze this original project idea.

USER'S PROJECT IDEA:
{instructions}
"""

        response = generate_gemini_response(client, prompt)

        result = parse_gemini_response(response)

        return jsonify({
            "message": "AI analysis completed successfully!",
            "result": json.dumps(result, ensure_ascii=False)
        })

    except Exception as error:
        print("Gemini analysis error:", error)

        error_text = str(error).upper()

        if any(
            code in error_text
            for code in ["503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED"]
        ):
            return jsonify({
                "error": (
                    "Gemini is currently experiencing high demand. "
                    "Please wait a little and try again."
                )
            }), 503

        return jsonify({
            "error": (
                "Unable to analyze the instructions. "
                "Please check your connection and try again."
            )
        }), 500


# Refine project requirements using user answers
@main.route("/refine", methods=["POST"])
def refine():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "error": "Invalid request."
        }), 400

    instructions = data.get("instructions")
    answers = data.get("answers")

    if not isinstance(instructions, str) or not instructions.strip():
        return jsonify({
            "error": "Project instructions are required."
        }), 400

    if not isinstance(answers, list) or not answers:
        return jsonify({
            "error": "Please provide answers to the follow-up questions."
        }), 400

    for item in answers:
        if (
            not isinstance(item, dict)
            or not isinstance(item.get("question"), str)
            or not isinstance(item.get("answer"), str)
            or not item["answer"].strip()
        ):
            return jsonify({
                "error": "Please provide a valid answer to every question."
            }), 400

    try:
        client = get_gemini_client()

        prompt = f"""
{get_analysis_instructions()}

Improve the original project requirements using the user's answers.

ORIGINAL PROJECT IDEA:
{instructions}

USER'S ANSWERS:
{json.dumps(answers, ensure_ascii=False)}

Important instructions:

- Combine the original project idea and the new answers.
- Update all affected requirements.
- Remove missing-information items that have now been answered.
- Identify remaining gaps accurately.
- Recalculate the quality score based on the updated requirements.
- Update the detailed project report.
- Ask only useful remaining follow-up questions.
- Do not treat unanswered details as confirmed requirements.
"""

        response = generate_gemini_response(client, prompt)

        result = parse_gemini_response(response)

        return jsonify({
            "message": "Requirements refined successfully!",
            "result": json.dumps(result, ensure_ascii=False)
        })

    except Exception as error:
        print("Gemini refinement error:", error)

        error_text = str(error).upper()

        if any(
            code in error_text
            for code in ["503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED"]
        ):
            return jsonify({
                "error": (
                    "Gemini is currently experiencing high demand. "
                    "Please wait a little and try refining again."
                )
            }), 503

        return jsonify({
            "error": (
                "Unable to refine requirements. "
                "Please try again."
            )
        }), 500


# Convert report content into readable PDF text
def report_value_to_text(value):
    if value is None:
        return "Not specified."

    if isinstance(value, list):
        return "; ".join(
            report_value_to_text(item) for item in value
        )

    if isinstance(value, dict):
        return "; ".join(
            f"{key.replace('_', ' ').title()}: "
            f"{report_value_to_text(item)}"
            for key, item in value.items()
        )

    return str(value)


# Generate and download project report as PDF
@main.route("/report-pdf", methods=["POST"])
def generate_report_pdf():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "error": "Invalid report request."
        }), 400

    report = data.get("report")

    if not isinstance(report, dict):
        return jsonify({
            "error": "A valid project report is required."
        }), 400

    try:
        pdf_buffer = BytesIO()

        document = SimpleDocTemplate(
            pdf_buffer,
            pagesize=A4,
            rightMargin=0.65 * inch,
            leftMargin=0.65 * inch,
            topMargin=0.7 * inch,
            bottomMargin=0.7 * inch
        )

        styles = getSampleStyleSheet()

        title_style = ParagraphStyle(
            "ReportTitle",
            parent=styles["Title"],
            fontName="Helvetica-Bold",
            fontSize=22,
            leading=28,
            textColor=colors.HexColor("#243b70"),
            alignment=TA_CENTER,
            spaceAfter=12
        )

        subtitle_style = ParagraphStyle(
            "ReportSubtitle",
            parent=styles["Normal"],
            fontSize=10,
            alignment=TA_CENTER,
            textColor=colors.HexColor("#64748b"),
            spaceAfter=22
        )

        heading_style = ParagraphStyle(
            "ReportHeading",
            parent=styles["Heading2"],
            fontSize=13,
            leading=18,
            textColor=colors.HexColor("#243b70"),
            spaceBefore=12,
            spaceAfter=7
        )

        body_style = ParagraphStyle(
            "ReportBody",
            parent=styles["BodyText"],
            fontSize=9.5,
            leading=15,
            spaceAfter=7
        )

        story = []

        project_title = report.get(
            "project_title",
            "Project Report"
        )

        story.append(
            Paragraph(
                escape(str(project_title)),
                title_style
            )
        )

        story.append(
            Paragraph(
                "Generated by BRIEFREADY - AI Requirement Intelligence",
                subtitle_style
            )
        )

        story.append(
            HRFlowable(
                width="100%",
                thickness=1,
                color=colors.HexColor("#d7dfed"),
                spaceAfter=15
            )
        )

        sections = [
            ("1. Project Objectives", "objectives"),
            ("2. User Roles", "user_roles"),
            ("3. Functional Requirements", "functional_requirements"),
            ("4. Non-Functional Requirements", "non_functional_requirements"),
            ("5. Technical Requirements", "technical_requirements"),
            ("6. Acceptance Criteria", "acceptance_criteria"),
            ("7. Risks and Assumptions", "risks_and_assumptions")
        ]

        for heading, key in sections:
            story.append(
                Paragraph(heading, heading_style)
            )

            content = report.get(key, [])

            if not content:
                content = ["Not specified."]

            if not isinstance(content, list):
                content = [content]

            for item in content:
                text = escape(report_value_to_text(item))

                story.append(
                    Paragraph(
                        f"&bull; {text}",
                        body_style
                    )
                )

        story.append(Spacer(1, 18))

        story.append(
            Paragraph(
                "End of Project Report",
                subtitle_style
            )
        )

        document.build(story)

        pdf_buffer.seek(0)

        return send_file(
            pdf_buffer,
            mimetype="application/pdf",
            as_attachment=True,
            download_name="BRIEFREADY_Project_Report.pdf"
        )

    except Exception as error:
        print("PDF generation error:", error)

        return jsonify({
            "error": "Unable to generate the project report PDF."
        }), 500
