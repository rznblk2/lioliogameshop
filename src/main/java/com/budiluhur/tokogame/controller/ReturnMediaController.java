package com.budiluhur.tokogame.controller;

import com.budiluhur.tokogame.service.ReturnClaimService;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Locale;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/returns/media")
public class ReturnMediaController {

    private final ReturnClaimService returnClaimService;

    public ReturnMediaController(ReturnClaimService returnClaimService) {
        this.returnClaimService = returnClaimService;
    }

    @GetMapping("/{fileName:.+}")
    public ResponseEntity<Resource> streamMedia(@PathVariable String fileName, Authentication authentication) {
        if (!fileName.matches("[A-Za-z0-9_-]+\\.(?i:jpe?g|png|webp|gif|mp4|webm|mov|ogg)")) {
            return ResponseEntity.notFound().build();
        }
        if (authentication.getPrincipal() instanceof String customerId
                && !returnClaimService.canViewMedia(customerId, fileName)) {
            return ResponseEntity.notFound().build();
        }

        Resource resource = new FileSystemResource(returnClaimService.getUploadDirectory().toPath().resolve(fileName));
        if (!resource.isReadable()) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(resolveMime(fileName)))
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .body(resource);
    }

    private String resolveMime(String fileName) {
        String low = fileName.toLowerCase(Locale.ROOT);
        if (low.endsWith(".png")) return "image/png";
        if (low.endsWith(".webp")) return "image/webp";
        if (low.endsWith(".gif")) return "image/gif";
        if (low.endsWith(".mp4")) return "video/mp4";
        if (low.endsWith(".webm")) return "video/webm";
        if (low.endsWith(".mov")) return "video/quicktime";
        if (low.endsWith(".ogg")) return "video/ogg";
        return "image/jpeg";
    }
}
