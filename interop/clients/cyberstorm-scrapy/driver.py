# Runs the example spider (examples/scrapy-spider/main.py, unchanged) once against
# TARGET, with the suite Ed25519 key as WEB_BOT_AUTH_SIGNING_KEY. Reads the key at runtime.
import importlib.util
import json
import os

from scrapy.crawler import CrawlerProcess

spec = importlib.util.spec_from_file_location("wba_example_main", os.environ["SPIDER"])
main = importlib.util.module_from_spec(spec)
spec.loader.exec_module(main)

keys = json.load(open(os.environ["KEY"]))
process = CrawlerProcess(
    settings={
        "WEB_BOT_AUTH_SIGNING_KEY": json.dumps(keys["ed"]),
        # INFO would log "Overridden settings", which include the private key.
        "LOG_LEVEL": "WARNING",
        "TELNETCONSOLE_ENABLED": False,
    }
)
crawler = process.create_crawler(main.WebBotAuthSpider)
sent = []


def on_response(response, request, spider):
    sent.append((response.status, request.headers.to_unicode_dict()))


from scrapy import signals  # noqa: E402

crawler.signals.connect(on_response, signal=signals.response_received)
process.crawl(crawler, start_urls=[os.environ["TARGET"]])
process.start()
for status, headers in sent:
    for k, v in headers.items():
        print(f"{k}: {v}")
    print("HTTP", status)
