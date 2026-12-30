package dev.rupom.project.airbnb.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import dev.rupom.project.airbnb.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id")
    Optional<User> lockAccount(Long id);

    java.util.List<User> findByRolesContaining(dev.rupom.project.airbnb.entity.enums.UserRole role);

    long countByHostingRequestedAtIsNotNull();

    @Query("""
        select u from User u where (lower(u.name) like lower(concat('%', :term, '%'))
          or lower(u.email) like lower(concat('%', :term, '%')))
          and (:pending = false or u.hostingRequestedAt is not null)
          and (:role = 'All'
            or (:role = 'Admin' and dev.rupom.project.airbnb.entity.enums.UserRole.Admin member of u.roles)
            or (:role = 'Host' and dev.rupom.project.airbnb.entity.enums.UserRole.Manager member of u.roles
                and dev.rupom.project.airbnb.entity.enums.UserRole.Admin not member of u.roles)
            or (:role = 'Guest' and dev.rupom.project.airbnb.entity.enums.UserRole.Manager not member of u.roles
                and dev.rupom.project.airbnb.entity.enums.UserRole.Admin not member of u.roles))
          order by u.id desc
        """)
    Page<User> directory(String term, boolean pending, String role, Pageable page);

    Boolean existsByEmail(String email);
}
