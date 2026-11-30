
package com.universidad.servicio_autenticacion.controller;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.time.Instant;
import java.util.ArrayList;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import org.springframework.security.core.Authentication;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;

import com.universidad.servicio_autenticacion.model.Usuario;
import com.universidad.servicio_autenticacion.repository.UsuarioRepository;

@RestController
@RequestMapping("/api/usuarios")
public class UsuarioController {

    private static final Set<String> ROLES_VALIDOS = Set.of(
        "ADMINISTRADOR",
        "SECRETARIA",
        "DOCENTE",
        "ESTUDIANTE"
    );

    private final UsuarioRepository usuarioRepository;
private final PasswordEncoder passwordEncoder;
private final MongoTemplate mongoTemplate;

public UsuarioController(
        UsuarioRepository usuarioRepository,
        PasswordEncoder passwordEncoder,
        MongoTemplate mongoTemplate) {

    this.usuarioRepository = usuarioRepository;
    this.passwordEncoder = passwordEncoder;
    this.mongoTemplate = mongoTemplate;
}

public record UsuarioRespuesta(
    String id,
    String nombre,
    String correo,
    String rol,
    boolean activo,
    Instant fechaCreacion,
    Instant fechaModificacion,
    String creadoPor,
    String modificadoPor
) {}

    public record CrearUsuarioRequest(
        String nombre,
        String correo,
        String password,
        String rol
    ) {}

    public record EditarUsuarioRequest(
        String nombre,
        String correo,
        String rol
    ) {}

    private UsuarioRespuesta convertirRespuesta(Usuario usuario) {
    return new UsuarioRespuesta(
        usuario.getId(),
        usuario.getNombre(),
        usuario.getCorreo(),
        usuario.getRol(),
        usuario.isActivo(),
        usuario.getFechaCreacion(),
        usuario.getFechaModificacion(),
        usuario.getCreadoPor(),
        usuario.getModificadoPor()
    );
}

    private boolean nombreValido(String nombre) {
        return nombre != null && !nombre.isBlank();
    }

    private boolean correoValido(String correo) {
        return correo != null
            && correo.trim().matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    }

    private boolean rolValido(String rol) {
        return rol != null && ROLES_VALIDOS.contains(rol);
    }

    // LISTAR USUARIOS
    @GetMapping
    public ResponseEntity<List<UsuarioRespuesta>> listarUsuarios() {

        List<UsuarioRespuesta> usuarios = usuarioRepository
            .findAll()
            .stream()
            .map(this::convertirRespuesta)
            .toList();

        return ResponseEntity.ok(usuarios);
    }


// CONSULTA PAGINADA DE USUARIOS

public record UsuariosPaginadosRespuesta(
    List<UsuarioRespuesta> contenido,
    long totalElementos,
    int totalPaginas,
    int paginaActual,
    int tamanio,
    long totalUsuarios,
    long totalActivos,
    long totalInactivos
) {}

@GetMapping("/paginados")
public ResponseEntity<UsuariosPaginadosRespuesta> listarPaginados(
        @RequestParam(defaultValue = "0") int pagina,
        @RequestParam(defaultValue = "5") int tamanio,
        @RequestParam(defaultValue = "") String busqueda,
        @RequestParam(defaultValue = "") String rol,
        @RequestParam(defaultValue = "") String estado,
        @RequestParam(defaultValue = "nombre") String ordenarPor,
        @RequestParam(defaultValue = "asc") String direccion) {

    pagina = Math.max(0, pagina);
    tamanio = Math.max(1, Math.min(tamanio, 100));

    Set<String> camposPermitidos = Set.of(
        "nombre",
        "correo",
        "rol",
        "activo",
        "fechaCreacion",
        "fechaModificacion"
    );

    if (!camposPermitidos.contains(ordenarPor)) {
        ordenarPor = "nombre";
    }

    Sort.Direction orden = "desc".equalsIgnoreCase(direccion)
        ? Sort.Direction.DESC
        : Sort.Direction.ASC;

    List<Criteria> filtros = new ArrayList<>();

    if (!busqueda.isBlank()) {

        Pattern patron = Pattern.compile(
            Pattern.quote(busqueda.trim()),
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
        );

        filtros.add(new Criteria().orOperator(
            Criteria.where("nombre").regex(patron),
            Criteria.where("correo").regex(patron),
            Criteria.where("rol").regex(patron)
        ));
    }

    if (ROLES_VALIDOS.contains(rol)) {
        filtros.add(Criteria.where("rol").is(rol));
    }

    if ("activo".equalsIgnoreCase(estado)) {
        filtros.add(Criteria.where("activo").ne(false));
    } else if ("inactivo".equalsIgnoreCase(estado)) {
        filtros.add(Criteria.where("activo").is(false));
    }

    Query consulta = new Query();

    if (!filtros.isEmpty()) {
        consulta.addCriteria(
            new Criteria().andOperator(
                filtros.toArray(new Criteria[0])
            )
        );
    }

    long totalElementos = mongoTemplate.count(
        consulta, Usuario.class
    );

    int totalPaginas = (int) Math.ceil(
        (double) totalElementos / tamanio
    );

    pagina = Math.min(
        pagina, Math.max(0, totalPaginas - 1)
    );

    Sort ordenamiento = Sort.by(
    Sort.Direction.DESC, "activo"
);

if (!"activo".equals(ordenarPor)) {
    ordenamiento = ordenamiento.and(
        Sort.by(orden, ordenarPor)
    );
}

ordenamiento = ordenamiento.and(
    Sort.by(Sort.Direction.ASC, "id")
);

consulta.with(PageRequest.of(
    pagina,
    tamanio,
    ordenamiento
));

    List<UsuarioRespuesta> contenido = mongoTemplate
        .find(consulta, Usuario.class)
        .stream()
        .map(this::convertirRespuesta)
        .toList();

    long totalUsuarios = usuarioRepository.count();

    long totalInactivos = mongoTemplate.count(
        Query.query(Criteria.where("activo").is(false)),
        Usuario.class
    );

    long totalActivos = totalUsuarios - totalInactivos;

    return ResponseEntity.ok(
        new UsuariosPaginadosRespuesta(
            contenido,
            totalElementos,
            totalPaginas,
            pagina,
            tamanio,
            totalUsuarios,
            totalActivos,
            totalInactivos
        )
    );
}

    // CREAR USUARIO
    @PostMapping
    public ResponseEntity<?> crearUsuario(
            @RequestBody CrearUsuarioRequest request) {

        if (request == null
                || !nombreValido(request.nombre())
                || !correoValido(request.correo())
                || request.password() == null
                || request.password().length() < 12
                || !rolValido(request.rol())) {

            return ResponseEntity.badRequest().body(
                Map.of(
                    "mensaje",
                    "Datos invalidos. Verifica nombre, correo, rol y contraseña (minimo 12 caracteres)."
                )
            );
        }

        String correo = request.correo().trim().toLowerCase();

        if (usuarioRepository.existsByCorreo(correo)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(
                Map.of("mensaje", "El correo ya esta registrado")
            );
        }

        Usuario usuario = new Usuario(
            request.nombre().trim(),
            correo,
            passwordEncoder.encode(request.password()),
            request.rol()
        );

        usuario.setActivo(true);

        Usuario guardado = usuarioRepository.save(usuario);

        return ResponseEntity.status(HttpStatus.CREATED)
            .body(convertirRespuesta(guardado));
    }

    // EDITAR USUARIO
    @PutMapping("/{id}")
    public ResponseEntity<?> editarUsuario(
            @PathVariable String id,
            @RequestBody EditarUsuarioRequest request) {

        if (request == null
                || !nombreValido(request.nombre())
                || !correoValido(request.correo())
                || !rolValido(request.rol())) {

            return ResponseEntity.badRequest().body(
                Map.of("mensaje", "Nombre, correo o rol invalidos")
            );
        }

        Usuario usuario = usuarioRepository.findById(id).orElse(null);

        if (usuario == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(
                Map.of("mensaje", "Usuario no encontrado")
            );
        }

        String correo = request.correo().trim().toLowerCase();

        var usuarioConCorreo = usuarioRepository.findByCorreo(correo);

        if (usuarioConCorreo.isPresent()
                && !usuarioConCorreo.get().getId().equals(id)) {

            return ResponseEntity.status(HttpStatus.CONFLICT).body(
                Map.of("mensaje", "El correo ya pertenece a otro usuario")
            );
        }

        usuario.setNombre(request.nombre().trim());
        usuario.setCorreo(correo);
        usuario.setRol(request.rol());

        Usuario actualizado = usuarioRepository.save(usuario);

        return ResponseEntity.ok(convertirRespuesta(actualizado));
    }

    
    public record CambiarEstadoRequest(
        Boolean activo
    ) {}

    // ACTIVAR O DESACTIVAR USUARIO
    @PatchMapping("/{id}/estado")
    public ResponseEntity<?> cambiarEstado(
            @PathVariable String id,
            @RequestBody CambiarEstadoRequest request,
            Authentication authentication) {

        if (request == null || request.activo() == null) {
            return ResponseEntity.badRequest().body(
                Map.of("mensaje", "Debes indicar el estado del usuario")
            );
        }

        Usuario usuario = usuarioRepository.findById(id).orElse(null);

        if (usuario == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(
                Map.of("mensaje", "Usuario no encontrado")
            );
        }

        // Impedir que el administrador desactive su propia cuenta
        if (!request.activo()
                && usuario.getId().equals(authentication.getName())) {
            return ResponseEntity.badRequest().body(
                Map.of("mensaje", "No puedes desactivar tu propia cuenta")
            );
        }

        usuario.setActivo(request.activo());

        Usuario actualizado = usuarioRepository.save(usuario);

        return ResponseEntity.ok(
            Map.of(
                "mensaje", request.activo()
                    ? "Usuario activado correctamente"
                    : "Usuario desactivado correctamente",
                "usuario", convertirRespuesta(actualizado)
            )
        );
    }

    
    public record RestablecerPasswordRequest(
        String nuevaPassword
    ) {}

    // RESTABLECER CONTRASEÑA DE UN USUARIO
    @PatchMapping("/{id}/password")
    public ResponseEntity<?> restablecerPassword(
            @PathVariable String id,
            @RequestBody RestablecerPasswordRequest request) {

        if (request == null
                || request.nuevaPassword() == null
                || request.nuevaPassword().length() < 12) {

            return ResponseEntity.badRequest().body(
                Map.of(
                    "mensaje",
                    "La nueva contraseña debe tener al menos 12 caracteres"
                )
            );
        }

        Usuario usuario = usuarioRepository.findById(id).orElse(null);

        if (usuario == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(
                Map.of("mensaje", "Usuario no encontrado")
            );
        }

        usuario.setPassword(
            passwordEncoder.encode(request.nuevaPassword())
        );

        usuarioRepository.save(usuario);

        return ResponseEntity.ok(
            Map.of("mensaje", "Contraseña restablecida correctamente")
        );
    }


}
