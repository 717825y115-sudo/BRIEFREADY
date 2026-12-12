
from flask import Blueprint, request, jsonify, current_app
from google import genai

main = Blueprint("main", __name__)


@main.route("/analyze", methods=["POST"])
def analyze():
    data = request.get_json()

    if not data or not data.get("instructions", "").strip():
        return jsonify({
            "error": "Please enter your project instructions."
        }), 400

    instructions = data["instructions"].strip()

    api_key = current_app.config.get("GEMINI_API_KEY")

    if not api_key:
        return jsonify({
            "error": "Gemini API key is not configured."
        }), 500

    try:
        client = genai.Client(api_key=api_key)

        prompt = f"""
        Analyze the following project instructions.

        Return your answer in JSON format with exactly these keys:
        {{
            "clarified_requirements": "Clear and organized project requirements",
            "missing_information": "Details that are missing or unclear",
            "ai_suggestions": "Useful suggestions to improve the project"
        }}

        Project instructions:
        {instructions}
        """

        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt
        )

        return jsonify({
            "message": "AI analysis completed successfully!",
            "result": response.text
        })

    except Exception as error:
        print("Gemini error:", error)

        return jsonify({
            "error": "Unable to analyze the instructions. Please try again."
        }), 500
