# Air applications

| Project | Entry points | Dependencies |
| --- | --- | --- |
| [OCR](air_ocr/) | [Page recognition](air_ocr/air_ocr_page.airs), [recognizer](air_ocr/ppocr_rec.airs) | Local model files and a matching compiler |
| [PDF Renamer](pdf_renamer/) | [Assembler source](pdf_renamer/pdf_renamer.airs), [compact source](pdf_renamer/pdf_renamer.air) | OCR, spreadsheet and archive helpers, local data |
| [Voucher Finder](voucher_finder/) | [Air program](voucher_finder/vf.air), [benchmark](voucher_finder/bench_vf.py) | Windows comparison setup, reference Python and Rust projects |

Keep document inputs, model weights and generated outputs local. The existing applications have platform-specific dependencies. Run `make audit-apps` to see each source's verification result with the repository’s Blood bootstrap verifier. Use `make apps` to compile them under build/apps without launching them. The self-hosted compiler uses a different intrinsic table. See the [build guide](../docs/build.md).
