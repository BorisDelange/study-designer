#!/bin/sh
# The site's base, as the image was built with, for nginx's template (SD_BASE_PATH, "" at the root).
export SD_BASE_PATH="$(cat /etc/sd-base)"
# nginx's own entrypoint substitutes only the variables it is told of.
export NGINX_ENVSUBST_FILTER="^(SD_|API_)"
