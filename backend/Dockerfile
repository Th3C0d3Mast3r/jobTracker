# JobTracker backend: Express API + the Python job scraper (backend/jobscraper).
FROM node:22-bookworm-slim

# Python for the scraper, in its own virtualenv.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && python3 -m venv /opt/py \
 && /opt/py/bin/pip install --no-cache-dir requests beautifulsoup4 lxml urllib3

# Optional: a headless browser for the few career sites that only render in JavaScript (adds ~400 MB).
ARG INSTALL_BROWSER=false
RUN if [ "$INSTALL_BROWSER" = "true" ]; then \
      /opt/py/bin/pip install --no-cache-dir playwright && /opt/py/bin/playwright install --with-deps chromium; \
    fi
# Optional: the Anthropic SDK, only needed when the search agent uses provider=anthropic.
ARG INSTALL_AGENT_SDK=false
RUN if [ "$INSTALL_AGENT_SDK" = "true" ]; then /opt/py/bin/pip install --no-cache-dir anthropic; fi

ENV PYTHON_BIN=/opt/py/bin/python \
    PYTHONDONTWRITEBYTECODE=1 \
    NODE_ENV=production \
    PORT=6500

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY . .

USER node
EXPOSE 6500
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://localhost:6500/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
