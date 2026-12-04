# Gary Illyes's mod_web_bot_auth (listed in the draft's Implementations appendix),
# built from a pinned commit following its README (Debian apache2), with one
# include-order change so that it compiles (see below).
FROM debian:bookworm-slim
ARG COMMIT=0af4ad4
RUN apt-get update && apt-get install -y --no-install-recommends apache2 apache2-dev gcc libc6-dev libcurl4-openssl-dev libssl-dev ca-certificates git \
 && rm -rf /var/lib/apt/lists/*
# As published, the file includes http_config.h before httpd.h and does not compile
# against Apache 2.4 headers. The only change made: include httpd.h first.
RUN git clone https://github.com/garyillyes/web-bot-auth-apache /src && cd /src && git checkout $COMMIT \
 && sed -i '0,/#include "ap_config.h"/s//#include "httpd.h"\n#include "ap_config.h"/' mod_web_bot_auth.c \
 && apxs -c -i mod_web_bot_auth.c -lcurl -lssl -lcrypto
COPY pki/ca.crt /usr/local/share/ca-certificates/wbac-test-ca.crt
RUN update-ca-certificates
RUN echo 'LoadModule web_bot_auth_module /usr/lib/apache2/modules/mod_web_bot_auth.so' > /etc/apache2/mods-available/web_bot_auth.load \
 && a2enmod web_bot_auth \
 && mkdir -p /var/www/html/protected && echo ok > /var/www/html/protected/index.html \
 && printf '<Location /protected>\n  SetHandler web-bot-auth\n</Location>\nLogLevel warn web_bot_auth:debug\n' > /etc/apache2/conf-enabled/web-bot-auth.conf
CMD ["apachectl", "-D", "FOREGROUND"]
