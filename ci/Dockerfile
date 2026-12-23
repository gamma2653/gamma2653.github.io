# What the browser jobs in ci.json run in: Node, Chromium for Lighthouse, and the libraries Playwright's
# browsers need. The browsers themselves are installed by the job, at the version package-lock.json names.
FROM node:26-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends chromium \
    && npx --yes playwright@1.65.2 install-deps && rm -rf /var/lib/apt/lists/*
# Chromium does not start its sandbox as root in a container.
RUN printf '#!/bin/sh\nexec chromium --no-sandbox "$@"\n' > /usr/local/bin/chrome && chmod +x /usr/local/bin/chrome
ENV CHROME_PATH=/usr/local/bin/chrome PLAYWRIGHT_BROWSERS_PATH=/cache/ms-playwright
