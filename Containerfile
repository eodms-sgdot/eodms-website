FROM ubuntu:26.04

RUN apt-get update && apt-get install -y --no-install-recommends nodejs npm
WORKDIR /site
COPY site/ .
RUN npm ci && npm run build
