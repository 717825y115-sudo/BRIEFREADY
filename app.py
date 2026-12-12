
from flask import Flask, render_template
from dotenv import load_dotenv
import os

load_dotenv() 
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
from routes.main import main

app = Flask(__name__)
app.config["GEMINI_API_KEY"] = GEMINI_API_KEY

app.register_blueprint(main)


@app.route("/")
def home():
    return render_template("index.html")


if __name__ == "__main__":
    app.run(debug=True)
