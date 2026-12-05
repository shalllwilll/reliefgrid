# Build from the app/ folder: docker build -f services/triage/Dockerfile .
FROM python:3.13-slim
WORKDIR /app/services/triage
COPY services/triage/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY shared/lexicon.json /app/shared/lexicon.json
COPY services/triage/ .
EXPOSE 5001
HEALTHCHECK CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:5001/health')"
CMD ["gunicorn", "-b", "0.0.0.0:5001", "-w", "2", "server:app"]
