import { Directive, ElementRef, inject } from "@angular/core";

/** Keep an unavailable agency image from leaving a broken image in the layout. */
@Directive({
  selector: "img[viajesImage]",
  standalone: true,
  host: { "(error)": "usePlaceholder()" },
})
export class TravelImageDirective {
  private readonly element = inject<ElementRef<HTMLImageElement>>(ElementRef);

  protected usePlaceholder(): void {
    const image = this.element.nativeElement;
    const fallback = new URL("/placeholder.svg", image.ownerDocument.baseURI)
      .href;
    if (image.src === fallback) return;
    image.removeAttribute("srcset");
    image.src = fallback;
  }
}
