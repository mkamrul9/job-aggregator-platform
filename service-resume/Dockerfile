# service-resume/Dockerfile
FROM python:3.11-slim

WORKDIR /app

# Fonts for generated PDFs: Latin, Greek, Cyrillic and Bengali
RUN apt-get update && apt-get install -y --no-install-recommends fonts-noto-core \
    && mkdir -p /usr/share/fonts/seekers \
    && cp /usr/share/fonts/truetype/noto/NotoSans-Regular.ttf /usr/share/fonts/truetype/noto/NotoSans-Bold.ttf \
          /usr/share/fonts/truetype/noto/NotoSansBengali-Regular.ttf /usr/share/fonts/truetype/noto/NotoSansBengali-Bold.ttf \
          /usr/share/fonts/seekers/ \
    && apt-get purge -y fonts-noto-core && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy the application code and shared protos
COPY . .

# Run as non-root user
RUN useradd -m -u 1001 appuser && chown -R appuser:appuser /app
USER appuser

# Expose FastAPI (8000) and gRPC (50051)
EXPOSE 8000 50051

# Start the REST API by default (docker-compose will override this for the gRPC container)
# A busy processor can make a healthy worker slow to answer, so allow 30 seconds before replacing it
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "4", "--timeout-worker-healthcheck", "30"]
