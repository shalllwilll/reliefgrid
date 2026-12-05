# Build from the app/ folder: docker build -f services/core/Dockerfile .
FROM python:3.13-slim
WORKDIR /app/services/core
COPY services/core/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY services/core/ .
RUN python manage.py migrate --noinput && python manage.py seed_core
EXPOSE 8001
CMD ["gunicorn", "-b", "0.0.0.0:8001", "-w", "2", "core.wsgi:application"]
