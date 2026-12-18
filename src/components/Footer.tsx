import { m } from "framer-motion";
import { useContent } from "@/content/ContentProvider";
import { formatFooter } from "@shared/content";

const Footer = () => {
  const { footer } = useContent();
  return (
    <footer className="py-8 border-t border-border">
      <div className="container px-6">
        <m.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          className="flex items-center justify-center text-center"
        >
          <p className="text-muted-foreground text-sm">
            {formatFooter(footer.text)}
          </p>
        </m.div>
      </div>
    </footer>
  );
};

export default Footer;
